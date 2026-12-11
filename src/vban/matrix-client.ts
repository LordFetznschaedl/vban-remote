import dgram from "node:dgram";
import { EventEmitter } from "node:events";

import { normalizeKey, parseAssignments, type Assignment } from "../matrix/script";
import { chunkStatements, decodeTextPacket, encodeTextPacket } from "./packet";

/**
 * Connection settings, stored in the Stream Deck global settings.
 */
export type ConnectionSettings = {
	/** Host name or IP address of the computer running VB-Audio Matrix. */
	host: string;
	/** UDP port VB-Audio Matrix is listening on for VBAN. */
	port: number;
	/** Name of the VBAN-TEXT incoming stream configured in Matrix. */
	streamName: string;
	/** Interval in ms used to request the state of visible actions; 0 disables polling. */
	pollInterval: number;
};

export const DEFAULT_CONNECTION: ConnectionSettings = {
	host: "127.0.0.1",
	port: 6980,
	streamName: "Command1",
	pollInterval: 15000
};

/** Minimum delay between two outgoing packets, Matrix may drop packets that arrive too fast. */
const MIN_SEND_INTERVAL_MS = 10;
/** Lowest accepted poll interval (when polling is enabled). */
const MIN_POLL_INTERVAL_MS = 1000;
/** Delay before the state is requested again after a command was sent. */
const REFRESH_DELAY_MS = 1000;

export type ClientEvents = {
	/** Emitted for every value received from Matrix (`path = value`) or stored locally. */
	value: [assignment: Assignment];
};

type Logger = {
	debug(...args: unknown[]): void;
	info(...args: unknown[]): void;
	warn(...args: unknown[]): void;
	error(...args: unknown[]): void;
};

/**
 * Sends VBAN-TEXT requests to VB-Audio Matrix and receives replies to `?` requests.
 *
 * Replies are sent by Matrix back to the address / port the request came from, so a single
 * socket bound to an ephemeral port is used for sending and receiving.
 */
export class MatrixClient extends EventEmitter<ClientEvents> {
	#settings: ConnectionSettings = { ...DEFAULT_CONNECTION };
	#socket: dgram.Socket | undefined;
	#frame = 0;
	#queue: Buffer[] = [];
	#sending = false;
	#lastSend = 0;
	#values = new Map<string, string>();
	#subscriptions = new Map<string, { path: string; refs: number }>();
	#pollTimer: NodeJS.Timeout | undefined;
	#refreshTimer: NodeJS.Timeout | undefined;

	constructor(private readonly logger: Logger) {
		super();
	}

	get settings(): Readonly<ConnectionSettings> {
		return this.#settings;
	}

	/**
	 * Applies new connection settings, invalid values fall back to the defaults.
	 */
	configure(settings: Partial<Record<keyof ConnectionSettings, unknown>>): void {
		const next = sanitizeConnection(settings);
		const changed = JSON.stringify(next) !== JSON.stringify(this.#settings);
		this.#settings = next;
		if (changed) {
			this.logger.info(`Matrix target ${next.host}:${next.port} stream "${next.streamName}", poll ${next.pollInterval} ms`);
			this.#values.clear();
			this.#restartPolling();
			// Refresh visible actions from the (possibly new) target.
			this.request([...this.#subscriptions.values()].map((s) => s.path));
		}
	}

	/**
	 * Sends one or more script statements to Matrix.
	 */
	send(statements: string | string[]): void {
		const list = Array.isArray(statements) ? statements : [statements];
		for (const chunk of chunkStatements(list)) {
			this.logger.debug(`VBAN-TEXT > ${chunk}`);
			this.#queue.push(encodeTextPacket(this.#settings.streamName, this.#frame++, chunk));
			this.#frame >>>= 0;
		}
		void this.#flush();
	}

	/**
	 * Sends a `?` request for each of the given parameter paths, replies are emitted as `value` events.
	 */
	request(paths: string[]): void {
		if (paths.length > 0) {
			this.send(paths.map((p) => `${p} = ?;`));
		}
	}

	/**
	 * Requests all subscribed paths once after the given delay, e.g. to pick up the state Matrix
	 * reports after a command. Calls within the delay are merged into a single request.
	 */
	refreshSoon(delayMs = REFRESH_DELAY_MS): void {
		clearTimeout(this.#refreshTimer);
		this.#refreshTimer = setTimeout(() => {
			this.#refreshTimer = undefined;
			this.request([...this.#subscriptions.values()].map((s) => s.path));
		}, delayMs);
	}

	/**
	 * Returns the last known value of a parameter path.
	 */
	get(path: string): string | undefined {
		return this.#values.get(normalizeKey(path));
	}

	/**
	 * Returns the last known value of a parameter path, also matching replies with a longer path.
	 * Example: the request `Slot(WIN1.OUT).Device = ?;` is answered as `Slot(WIN1.OUT).Device.WDM = "...";`.
	 */
	getByPrefix(path: string): string | undefined {
		const prefix = normalizeKey(path);
		const exact = this.#values.get(prefix);
		if (exact !== undefined) {
			return exact;
		}
		for (const [key, value] of this.#values) {
			if (key.startsWith(`${prefix}.`)) {
				return value;
			}
		}
		return undefined;
	}

	/**
	 * Stores a value locally (optimistic update after a set request).
	 */
	set(path: string, value: string): void {
		const key = normalizeKey(path);
		if (this.#values.get(key) !== value) {
			this.#values.set(key, value);
			this.emit("value", { path, key, value });
		}
	}

	/**
	 * Requests the given parameter paths now and registers them for periodic polling,
	 * returns a function to unregister them.
	 */
	subscribe(paths: string[]): () => void {
		const keys = paths.map((path) => {
			const key = normalizeKey(path);
			const entry = this.#subscriptions.get(key);
			if (entry) {
				entry.refs++;
			} else {
				this.#subscriptions.set(key, { path, refs: 1 });
			}
			return key;
		});
		this.request(paths);
		this.#restartPolling();

		let disposed = false;
		return () => {
			if (disposed) {
				return;
			}
			disposed = true;
			for (const key of keys) {
				const entry = this.#subscriptions.get(key);
				if (entry && --entry.refs <= 0) {
					this.#subscriptions.delete(key);
				}
			}
			this.#restartPolling();
		};
	}

	/**
	 * Sends `Command.Version = ?;` and resolves with the reply, or `undefined` on timeout.
	 */
	async probe(timeoutMs = 1500): Promise<string | undefined> {
		const key = normalizeKey("Command.Version");
		return new Promise((resolve) => {
			const onValue = (a: Assignment): void => {
				if (a.key === key) {
					done(a.value);
				}
			};
			const timer = setTimeout(() => done(undefined), timeoutMs);
			const done = (v: string | undefined): void => {
				clearTimeout(timer);
				this.off("value", onValue);
				resolve(v);
			};
			this.on("value", onValue);
			this.request(["Command.Version"]);
		});
	}

	dispose(): void {
		clearInterval(this.#pollTimer);
		clearTimeout(this.#refreshTimer);
		this.#socket?.close();
		this.#socket = undefined;
	}

	#getSocket(): dgram.Socket {
		if (this.#socket) {
			return this.#socket;
		}
		const socket = dgram.createSocket("udp4");
		socket.on("message", (msg, rinfo) => this.#onMessage(msg, `${rinfo.address}:${rinfo.port}`));
		socket.on("error", (err) => {
			this.logger.error(`VBAN socket error: ${err.message}`);
			socket.close();
			if (this.#socket === socket) {
				this.#socket = undefined;
			}
		});
		socket.bind(0);
		this.#socket = socket;
		return socket;
	}

	async #flush(): Promise<void> {
		if (this.#sending) {
			return;
		}
		this.#sending = true;
		try {
			while (this.#queue.length > 0) {
				const wait = this.#lastSend + MIN_SEND_INTERVAL_MS - Date.now();
				if (wait > 0) {
					await new Promise((r) => setTimeout(r, wait));
				}
				const packet = this.#queue.shift()!;
				const { host, port } = this.#settings;
				await new Promise<void>((resolve) => {
					this.#getSocket().send(packet, port, host, (err) => {
						if (err) {
							this.logger.warn(`VBAN send to ${host}:${port} failed: ${err.message}`);
						}
						resolve();
					});
				});
				this.#lastSend = Date.now();
			}
		} finally {
			this.#sending = false;
		}
	}

	#onMessage(msg: Buffer, from: string): void {
		const packet = decodeTextPacket(msg);
		if (!packet) {
			return;
		}
		this.logger.debug(`VBAN-TEXT < [${from} ${packet.streamName}] ${packet.text}`);
		for (const assignment of parseAssignments(packet.text)) {
			if (assignment.value === "Err") {
				this.logger.warn(`Matrix rejected request: ${assignment.path}`);
				continue;
			}
			this.#values.set(assignment.key, assignment.value);
			this.emit("value", assignment);
		}
	}

	/**
	 * Runs the poll timer only while polling is enabled and actions are subscribed.
	 */
	#restartPolling(): void {
		clearInterval(this.#pollTimer);
		this.#pollTimer = undefined;
		const { pollInterval } = this.#settings;
		if (pollInterval <= 0 || this.#subscriptions.size === 0) {
			return;
		}
		this.#pollTimer = setInterval(() => this.request([...this.#subscriptions.values()].map((s) => s.path)), pollInterval);
	}
}

/**
 * Validates connection settings coming from the property inspector.
 */
export function sanitizeConnection(raw: Partial<Record<keyof ConnectionSettings, unknown>>): ConnectionSettings {
	const host = typeof raw.host === "string" && raw.host.trim() ? raw.host.trim() : DEFAULT_CONNECTION.host;
	const port = Number.parseInt(String(raw.port ?? ""), 10);
	const streamName =
		typeof raw.streamName === "string" && raw.streamName.trim() ? raw.streamName.trim().slice(0, 16) : DEFAULT_CONNECTION.streamName;
	const poll = Number.parseInt(String(raw.pollInterval ?? ""), 10);
	return {
		host,
		port: Number.isInteger(port) && port > 0 && port < 65536 ? port : DEFAULT_CONNECTION.port,
		streamName,
		pollInterval: Number.isInteger(poll) && poll >= 0 ? (poll === 0 ? 0 : Math.max(MIN_POLL_INTERVAL_MS, poll)) : DEFAULT_CONNECTION.pollInterval
	};
}
