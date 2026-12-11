/**
 * Helpers to build and parse VB-Audio Matrix request script statements.
 *
 * Syntax reference: VB-Audio Matrix user manual, "Command Line Instruction Set" and
 * "Request Line Instruction Set". Indices are 1-based, SUID is a slot unique identifier
 * (e.g. ASIO128, VAIO1, WIN1.IN, VBAN1...).
 */

/** Lowest gain the plugin will send; anything at or below is sent as `-inf`. */
export const MIN_GAIN_DB = -60;
/** Highest gain the plugin will send. */
export const MAX_GAIN_DB = 12;

/**
 * Identifies a routing point (or a set of diagonal routing points, e.g. a stereo pair) in the grid.
 */
export type PointRef = {
	inSlot: string;
	inChannel: number;
	outSlot: string;
	outChannel: number;
	/** Number of linked channels: IN[i+k] -> OUT[j+k] for k in [0, count). */
	count: number;
};

/**
 * Normalizes a slot unique identifier entered by the user: trims, upper-cases and strips
 * a trailing `.IN` / `.OUT` that is added automatically.
 */
export function normalizeSlot(slot: string | undefined): string {
	return (slot ?? "")
		.trim()
		.toUpperCase()
		.replace(/\.(IN|OUT)$/, "");
}

function toInt(value: unknown, fallback: number): number {
	const n = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
	return Number.isFinite(n) && n >= 1 ? Math.floor(n) : fallback;
}

/**
 * Builds a {@link PointRef} from action settings, or `undefined` when the settings are incomplete.
 */
export function pointRefFromSettings(settings: PointSettings): PointRef | undefined {
	const inSlot = normalizeSlot(settings.inSlot);
	const outSlot = normalizeSlot(settings.outSlot);
	if (!inSlot || !outSlot) {
		return undefined;
	}
	return {
		inSlot,
		outSlot,
		inChannel: toInt(settings.inChannel, 1),
		outChannel: toInt(settings.outChannel, 1),
		count: Math.min(toInt(settings.channels, 1), 64)
	};
}

/**
 * Returns the `Point(...)` selectors for every point referenced by {@link ref}.
 */
export function pointSelectors(ref: PointRef): string[] {
	const selectors: string[] = [];
	for (let k = 0; k < ref.count; k++) {
		// No whitespace after the comma: Matrix answers `Point(A.IN[1], B.OUT[1])` with `Err`.
		selectors.push(`Point(${ref.inSlot}.IN[${ref.inChannel + k}],${ref.outSlot}.OUT[${ref.outChannel + k}])`);
	}
	return selectors;
}

/**
 * Formats a gain value for the Matrix script.
 */
export function formatGain(db: number): string {
	if (!Number.isFinite(db) || db <= MIN_GAIN_DB) {
		return "-inf";
	}
	return clampGain(db).toFixed(1);
}

/**
 * Formats a gain value for display on the Stream Deck.
 */
export function displayGain(db: number | undefined): string {
	if (db === undefined || Number.isNaN(db)) {
		return "?";
	}
	if (!Number.isFinite(db) || db <= MIN_GAIN_DB) {
		return "-inf";
	}
	return `${db > 0 ? "+" : ""}${db.toFixed(1)}`;
}

export function clampGain(db: number): number {
	return Math.min(MAX_GAIN_DB, Math.max(MIN_GAIN_DB, db));
}

/**
 * Parses a gain value returned by Matrix (e.g. `-6`, `-6.0`, `-inf`).
 */
export function parseGain(value: string | undefined): number | undefined {
	if (value === undefined) {
		return undefined;
	}
	const v = value.trim().toLowerCase();
	if (v === "-inf" || v === "-infinity") {
		return Number.NEGATIVE_INFINITY;
	}
	const n = Number.parseFloat(v);
	return Number.isNaN(n) ? undefined : n;
}

/**
 * Parses a boolean value returned by Matrix (`0` / `1`).
 */
export function parseBool(value: string | undefined): boolean | undefined {
	if (value === undefined) {
		return undefined;
	}
	const n = Number.parseFloat(value);
	return Number.isNaN(n) ? undefined : n !== 0;
}

/**
 * Builds a normalized lookup key for a parameter path, so that the request
 * `Point(A.IN[1],B.OUT[2]).Mute` matches a reply written as `Point(A.IN[1], B.OUT[2]).Mute`.
 */
export function normalizeKey(path: string): string {
	return path.replace(/\s+/g, "").toLowerCase();
}

export type Assignment = {
	/** Parameter path as received, e.g. `Point(VAIO1.IN[1], WIN1.OUT[1]).dBGain`. */
	path: string;
	/** Normalized key, see {@link normalizeKey}. */
	key: string;
	/** Raw value, quotes removed for string values. */
	value: string;
};

/**
 * Splits a script into statements, respecting quoted strings.
 */
export function splitStatements(script: string): string[] {
	const statements: string[] = [];
	let current = "";
	let quoted = false;
	for (const ch of script) {
		if (ch === '"') {
			quoted = !quoted;
		}
		if (!quoted && (ch === ";" || ch === "\n" || ch === "\r")) {
			if (current.trim()) {
				statements.push(current.trim());
			}
			current = "";
			continue;
		}
		current += ch;
	}
	if (current.trim()) {
		statements.push(current.trim());
	}
	return statements;
}

/**
 * Parses `path = value;` assignments contained in a reply from Matrix.
 */
export function parseAssignments(text: string): Assignment[] {
	const result: Assignment[] = [];
	for (const statement of splitStatements(text)) {
		const eq = statement.indexOf("=");
		if (eq <= 0) {
			continue;
		}
		const path = statement.slice(0, eq).trim();
		let value = statement.slice(eq + 1).trim();
		if (value === "?") {
			continue;
		}
		const comment = value.indexOf("//");
		if (comment >= 0 && !value.startsWith('"')) {
			value = value.slice(0, comment).trim();
		}
		if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
			value = value.slice(1, -1);
		}
		result.push({ path, key: normalizeKey(path), value });
	}
	return result;
}

/**
 * Removes whitespace following `,` and `:` outside of quoted strings.
 *
 * The Matrix manual writes selectors as `Point(SUID.IN[i], SUID.OUT[j])`, but Matrix rejects
 * the space after the comma (reply `Err`), so statements copied from the manual are compacted.
 */
export function compactStatement(statement: string): string {
	let result = "";
	let quoted = false;
	let skipSpace = false;
	for (const ch of statement) {
		if (ch === '"') {
			quoted = !quoted;
		}
		if (!quoted && skipSpace && (ch === " " || ch === "\t")) {
			continue;
		}
		skipSpace = !quoted && (ch === "," || ch === ":");
		result += ch;
	}
	return result;
}

/**
 * Normalizes a user supplied script into a list of compacted, `;` terminated statements.
 */
export function toStatements(script: string): string[] {
	return splitStatements(script).map((s) => `${compactStatement(s)};`);
}

/**
 * Settings shared by all actions working on a routing point.
 */
export type PointSettings = {
	inSlot?: string;
	inChannel?: number | string;
	outSlot?: string;
	outChannel?: number | string;
	channels?: number | string;
};
