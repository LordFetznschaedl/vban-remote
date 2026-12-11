/**
 * VBAN packet encoding / decoding for the VBAN-TEXT sub protocol.
 *
 * Header layout (28 bytes, see VBAN Protocol Specification):
 *   0..3   "VBAN" magic
 *   4      format_SR  : sub protocol (3 MSB) | bps index (5 LSB)
 *   5      format_nbs : unused for TEXT (0)
 *   6      format_nbc : sub channel (0)
 *   7      format_bit : text format (UTF-8 = 0x10)
 *   8..23  stream name, ASCII, zero padded (max 16 chars)
 *   24..27 frame counter, uint32 little endian
 * The text payload directly follows the header.
 */

export const VBAN_HEADER_SIZE = 28;
export const VBAN_STREAM_NAME_SIZE = 16;
/** A single VBAN-TEXT message must be smaller than 1436 bytes (header + payload). */
export const VBAN_MAX_PACKET_SIZE = 1436;
export const VBAN_MAX_TEXT_SIZE = VBAN_MAX_PACKET_SIZE - VBAN_HEADER_SIZE;

export const VBAN_PROTOCOL_MASK = 0xe0;
export const VBAN_PROTOCOL_TXT = 0x40;
/** Index of 256000 bps in the VBAN bps list, as used by Voicemeeter / MacroButtons. */
export const VBAN_BPS_INDEX_256000 = 18;
export const VBAN_TXT_UTF8 = 0x10;
export const VBAN_PROTOCOL_SERVICE = 0x60;
export const VBAN_SERVICE_FNCT_REPLY = 0x80;
/** Service type used by VB-Audio Matrix for replies to text requests (not in the VBAN spec). */
export const VBAN_SERVICE_REQUEST_REPLY = 2;

const MAGIC = Buffer.from("VBAN", "ascii");

export type VbanTextPacket = {
	streamName: string;
	frame: number;
	text: string;
};

/**
 * Encodes a VBAN-TEXT packet.
 */
export function encodeTextPacket(streamName: string, frame: number, text: string): Buffer {
	const header = Buffer.alloc(VBAN_HEADER_SIZE);
	MAGIC.copy(header, 0);
	header[4] = VBAN_PROTOCOL_TXT | VBAN_BPS_INDEX_256000;
	header[5] = 0;
	header[6] = 0;
	header[7] = VBAN_TXT_UTF8;
	header.write(streamName.slice(0, VBAN_STREAM_NAME_SIZE), 8, VBAN_STREAM_NAME_SIZE, "ascii");
	header.writeUInt32LE(frame >>> 0, 24);
	return Buffer.concat([header, Buffer.from(text, "utf8")]);
}

/**
 * Decodes a packet carrying text, returns `undefined` for any other packet.
 *
 * Accepted are VBAN-TEXT packets and the replies VB-Audio Matrix sends to `?` requests. Matrix
 * sends those as SERVICE packets (format_SR 0x60) with the reply bit set in format_nbs (0x80),
 * service type 2 in format_nbc, stream name "Request Reply" and the UTF-8 text as payload.
 */
export function decodeTextPacket(buffer: Buffer): VbanTextPacket | undefined {
	if (buffer.length < VBAN_HEADER_SIZE || !buffer.subarray(0, 4).equals(MAGIC)) {
		return undefined;
	}
	const protocol = buffer[4] & VBAN_PROTOCOL_MASK;
	const isText = protocol === VBAN_PROTOCOL_TXT;
	const isRequestReply =
		protocol === VBAN_PROTOCOL_SERVICE && (buffer[5] & VBAN_SERVICE_FNCT_REPLY) !== 0 && buffer[6] === VBAN_SERVICE_REQUEST_REPLY;
	if (!isText && !isRequestReply) {
		return undefined;
	}

	const rawName = buffer.subarray(8, 8 + VBAN_STREAM_NAME_SIZE);
	const end = rawName.indexOf(0);
	const streamName = rawName.subarray(0, end === -1 ? VBAN_STREAM_NAME_SIZE : end).toString("ascii");
	const frame = buffer.readUInt32LE(24);
	const encoding = (buffer[7] & 0xf0) === 0x20 ? "utf16le" : "utf8";
	const text = buffer.subarray(VBAN_HEADER_SIZE).toString(encoding).replace(/\0+$/, "");
	return { streamName, frame, text };
}

/**
 * Splits a script into packets that fit into a single VBAN-TEXT message. Statements are never split.
 */
export function chunkStatements(statements: string[], maxBytes = VBAN_MAX_TEXT_SIZE): string[] {
	const chunks: string[] = [];
	let current = "";
	for (const statement of statements) {
		const candidate = current ? `${current}\n${statement}` : statement;
		if (current && Buffer.byteLength(candidate, "utf8") > maxBytes) {
			chunks.push(current);
			current = statement;
		} else {
			current = candidate;
		}
	}
	if (current) {
		chunks.push(current);
	}
	return chunks;
}
