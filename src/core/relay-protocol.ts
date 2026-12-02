import { isIP } from "node:net";
import { RelayProtocolError } from "./relay-errors.js";

/**
 * Wire format shared with procage's relay control client.
 *
 * Every frame is a 4-byte big-endian payload length followed by the payload.
 * Payloads start with a one-byte message type. All integers are big-endian.
 *
 * - HELLO (3): u8 type, u8 version, u64 run_id, u32 pid
 * - HELLO_ACK (4): u8 type, u8 version, u32 protocol_version, u32 max_inflight, u64 run_id
 * - DECIDE_REQ (1): u8 type, u64 id, u16 resource_len, resource UTF-8, u16 port, u8 proto (1 TCP, 2 UDP)
 * - DECIDE_RESP (2): u8 type, u64 id, u8 verdict (0 deny, 1 allow), u16 reason_len, reason UTF-8
 *
 * A payload is at most 4096 bytes. The resource is the only network detail
 * Node sees: a DNS QNAME, TLS SNI, HTTP Host, QUIC SNI, or an IP literal.
 */

export const RELAY_DECIDE_REQUEST: number = 1 as const;
const RELAY_DECIDE_RESPONSE: number = 2 as const;
export const RELAY_HELLO: number = 3 as const;
export const RELAY_HELLO_ACK: number = 4 as const;

/** Envelope version carried by HELLO and HELLO_ACK. */
export const RELAY_MESSAGE_VERSION: number = 1 as const;
/** Semantic protocol version announced by HELLO_ACK. */
export const RELAY_PROTOCOL_VERSION: number = 1 as const;
export const RELAY_MAX_FRAME: number = 4096 as const;
/**
 * The relay never names a resource longer than this: a DNS name is at most
 * 253 bytes and an IP literal is far shorter. procage enforces the same bound
 * before it asks; the server rejects an oversized request instead of
 * answering a resource no permission rule can cover.
 */
export const RELAY_MAX_RESOURCE: number = 255 as const;
/** Reasons are diagnostic only and are truncated before they reach the wire. */
const RELAY_MAX_REASON_BYTES: number = 512 as const;

const RELAY_PROTO_TCP: number = 1 as const;
const RELAY_PROTO_UDP: number = 2 as const;

type RelayProto = typeof RELAY_PROTO_TCP  ;
export type RelayVerdict = 0 | 1;

export interface RelayHello {
  readonly version: number;
  readonly runId: bigint;
  readonly pid: number;
}

export interface RelayDecisionRequest {
  readonly id: bigint;
  readonly resource: string;
  readonly port: number;
  readonly proto: RelayProto;
}

export interface RelayDecisionResponse {
  readonly id: bigint;
  readonly verdict: RelayVerdict;
  readonly reason: string;
}

export { RelayProtocolError } from "./relay-errors.js";

const UTF8: InstanceType<typeof TextDecoder> = new TextDecoder("utf-8", { fatal: true });
const HOST_LABEL: RegExp = /^[A-Za-z0-9_](?:[A-Za-z0-9_-]*[A-Za-z0-9_])?$/;
const PORT_TEXT: RegExp = /^\d{1,5}$/;

/**
 * @param {string} value
 * @returns {boolean}
 */
function isPort(value: string): boolean {
  if (!PORT_TEXT.test(value)) return false;
  const port: number = Number(value);
  return port >= 1 && port <= 65535;
}

/**
 * @param {string} host
 * @returns {boolean}
 */
function isHostName(host: string): boolean {
  const trimmed: string = host.endsWith(".") ? host.slice(0, -1) : host;
  if (trimmed.length === 0) return false;
  return trimmed.split(".").every((label: string) : boolean => HOST_LABEL.test(label));
}

/**
 * Validates a bracketed IPv6 literal with an optional port.
 *
 * @param {string} resource
 * @returns {boolean}
 */
function isBracketedResource(resource: string): boolean {
  const end: number = resource.indexOf("]");
  if (end < 0) return false;
  if (isIP(resource.slice(1, end)) !== 6) return false;
  const rest: string = resource.slice(end + 1);
  if (rest.length === 0) return true;
  if (!rest.startsWith(":")) return false;
  return isPort(rest.slice(1));
}

/**
 * Validates a bare host name or IP literal with an optional port.
 *
 * @param {string} resource
 * @returns {boolean}
 */
function isHostResource(resource: string): boolean {
  const firstColon: number = resource.indexOf(":");
  if (firstColon === -1) return isHostName(resource);
  if (firstColon !== resource.lastIndexOf(":")) return isIP(resource) === 6;
  if (!isPort(resource.slice(firstColon + 1))) return false;
  return isHostName(resource.slice(0, firstColon));
}

/**
 * A resource is a DNS name, IP literal, or HTTP Host (optionally host:port).
 * IPv6 literals may be bare or bracketed for the Host form. Wildcards, glob
 * metacharacters, malformed brackets, invalid ports and other URI syntax are
 * rejected before they can reach a wildcard-aware permission layer.
 *
 * @param {string} resource
 * @returns {boolean}
 */
function isRelayResource(resource: string): boolean {
  if (resource.startsWith("[")) return isBracketedResource(resource);
  if (resource.includes("[") || resource.includes("]")) return false;
  return isHostResource(resource);
}

/** Wrap one payload in the length prefix.
 *
 * @param {Buffer} payload
 * @returns {Buffer}
 */
export function encodeFrame(payload: Buffer): Buffer {
  if (payload.length === 0 || payload.length > RELAY_MAX_FRAME) {
    throw new RelayProtocolError(`relay frame length out of range: ${String(payload.length)}`);
  }
  const frame: Buffer<ArrayBuffer> = Buffer.allocUnsafe(4 + payload.length);
  frame.writeUInt32BE(payload.length, 0);
  payload.copy(frame, 4);
  return frame;
}

/** Read and validate the length prefix from a complete 4-byte header.
 *
 * @param {Buffer} header
 * @returns {number}
 */
export function readFrameLength(header: Buffer): number {
  if (header.length < 4) {
    throw new RelayProtocolError("relay frame header is incomplete");
  }
  const length: number = header.readUInt32BE(0);
  if (length === 0 || length > RELAY_MAX_FRAME) {
    throw new RelayProtocolError(`relay frame length out of range: ${String(length)}`);
  }
  return length;
}

/**
 * Incremental frame parser. A socket may deliver a header or payload in any
 * number of chunks, and several frames may arrive in one chunk.
 */
export class RelayFrameReader {
  private buffer: Buffer = Buffer.alloc(0);

  /**
   *
   * @param {Buffer} chunk
   * @returns {Buffer[]}
   */
  push(chunk: Buffer): Buffer[] {
    this.buffer = this.buffer.length === 0 ? chunk : Buffer.concat([this.buffer, chunk]);
    const frames: Buffer[] = [];
    for (;;) {
      if (this.buffer.length < 4) break;
      const length: number = readFrameLength(this.buffer.subarray(0, 4));
      if (this.buffer.length < length + 4) break;
      frames.push(this.buffer.subarray(4, length + 4));
      this.buffer = this.buffer.subarray(length + 4);
    }
    return frames;
  }
}

/**
 * Decodes a relay hello frame.
 *
 * @param {Buffer} payload
 * @returns {RelayHello}
 */
export function decodeHello(payload: Buffer): RelayHello {
  assertType(
    payload,
    RELAY_HELLO,
    "HELLO",
  );
  if (payload.length !== 14) {
    throw new RelayProtocolError(`HELLO payload length is ${String(payload.length)}, expected 14`);
  }
  const version: number = payload.readUInt8(1);
  if (version !== RELAY_MESSAGE_VERSION) {
    throw new RelayProtocolError(`unsupported relay message version: ${String(version)}`);
  }
  return {
    version,
    runId: payload.readBigUInt64BE(2),
    pid: payload.readUInt32BE(10),
  };
}

/**
 * Encodes a relay hello acknowledgement.
 *
 * @param {bigint} runId
 * @param {number} maxInflight
 * @returns {Buffer}
 */
export function encodeHelloAck(runId: bigint, maxInflight: number): Buffer {
  const payload: Buffer<ArrayBuffer> = Buffer.allocUnsafe(18);
  payload.writeUInt8(RELAY_HELLO_ACK, 0);
  payload.writeUInt8(RELAY_MESSAGE_VERSION, 1);
  payload.writeUInt32BE(RELAY_PROTOCOL_VERSION, 2);
  payload.writeUInt32BE(maxInflight, 6);
  payload.writeBigUInt64BE(runId, 10);
  return encodeFrame(payload);
}

/** Field offsets of a validated DECIDE_REQ payload. */
interface DecisionLayout {
  readonly id: bigint;
  readonly resourceStart: number;
  readonly portOffset: number;
  readonly protoOffset: number;
}

/**
 * Validates the DECIDE_REQ header and returns its field layout.
 *
 * @param {Buffer} payload
 * @returns {DecisionLayout}
 */
function decodeDecisionHeader(payload: Buffer): DecisionLayout {
  if (payload.length < 14) {
    throw new RelayProtocolError(`DECIDE_REQ payload length is ${String(payload.length)}, expected at least 14`);
  }

  const resourceLength: number = payload.readUInt16BE(9);
  if (resourceLength === 0 || resourceLength > RELAY_MAX_RESOURCE) {
    throw new RelayProtocolError(`DECIDE_REQ resource length out of range: ${String(resourceLength)}`);
  }
  const resourceStart: number = 11;
  const portOffset: number = resourceStart + resourceLength;
  const protoOffset: number = portOffset + 2;
  if (payload.length !== protoOffset + 1) {
    throw new RelayProtocolError("DECIDE_REQ length does not match its resource length");
  }
  return {
    id: payload.readBigUInt64BE(1),
    resourceStart,
    portOffset,
    protoOffset,
  };
}

/**
 * True when a resource contains whitespace or a control character.
 *
 * @param {string} resource
 * @returns {boolean}
 */
function hasForbiddenResourceChar(resource: string): boolean {
  for (let index: number = 0; index < resource.length; index++) {
    const code: number = resource.charCodeAt(index);
    if (code <= 0x20 || code === 0x7f) return true;
  }
  return false;
}

/**
 * Decodes and validates the DECIDE_REQ resource.
 *
 * @param {Buffer} payload
 * @param {DecisionLayout} layout
 * @returns {string}
 */
function decodeDecisionResource(payload: Buffer, layout: DecisionLayout): string {
  let resource: string;
  try {
    resource = UTF8.decode(payload.subarray(layout.resourceStart, layout.portOffset));
  } catch {
    throw new RelayProtocolError("DECIDE_REQ resource is not valid UTF-8");
  }
  if (hasForbiddenResourceChar(resource)) {
    throw new RelayProtocolError("DECIDE_REQ resource contains whitespace or control characters");
  }
  if (!isRelayResource(resource)) {
    throw new RelayProtocolError("DECIDE_REQ resource is not a valid host or IP literal");
  }
  return resource;
}

/**
 * Decodes the DECIDE_REQ destination port.
 *
 * @param {Buffer} payload
 * @param {DecisionLayout} layout
 * @returns {number}
 */
function decodeDecisionPort(payload: Buffer, layout: DecisionLayout): number {
  const port: number = payload.readUInt16BE(layout.portOffset);
  if (port === 0) {
    throw new RelayProtocolError("DECIDE_REQ port is zero");
  }
  return port;
}

/**
 * Decodes the DECIDE_REQ transport protocol.
 *
 * @param {Buffer} payload
 * @param {DecisionLayout} layout
 * @returns {RelayProto}
 */
function decodeDecisionProto(payload: Buffer, layout: DecisionLayout): RelayProto {
  const proto: number = payload.readUInt8(layout.protoOffset);
  if (proto !== RELAY_PROTO_TCP && proto !== RELAY_PROTO_UDP) {
    throw new RelayProtocolError(`unsupported DECIDE_REQ protocol: ${String(proto)}`);
  }
  return proto;
}

/**
 * Decodes a relay permission decision request.
 *
 * @param {Buffer} payload
 * @returns {RelayDecisionRequest}
 */
export function decodeDecisionRequest(payload: Buffer): RelayDecisionRequest {
  assertType(
    payload,
    RELAY_DECIDE_REQUEST,
    "DECIDE_REQ",
  );
  const layout: DecisionLayout = decodeDecisionHeader(payload);
  return {
    id: layout.id,
    resource: decodeDecisionResource(payload, layout),
    port: decodeDecisionPort(payload, layout),
    proto: decodeDecisionProto(payload, layout),
  };
}

/**
 * Encodes a relay permission decision request.
 *
 * @param {RelayDecisionRequest} request
 * @returns {Buffer}
 */
export function encodeDecisionRequest(request: RelayDecisionRequest): Buffer {
  const resource: Buffer<ArrayBuffer> = Buffer.from(request.resource, "utf8");
  if (resource.length === 0 || resource.length > RELAY_MAX_RESOURCE) {
    throw new RelayProtocolError(`DECIDE_REQ resource length out of range: ${String(resource.length)}`);
  }
  const payload: Buffer<ArrayBuffer> = Buffer.allocUnsafe(14 + resource.length);
  payload.writeUInt8(RELAY_DECIDE_REQUEST, 0);
  payload.writeBigUInt64BE(request.id, 1);
  payload.writeUInt16BE(resource.length, 9);
  resource.copy(payload, 11);
  payload.writeUInt16BE(request.port, 11 + resource.length);
  payload.writeUInt8(request.proto, 13 + resource.length);
  return encodeFrame(payload);
}

/**
 * Encodes a relay permission decision response.
 *
 * @param {RelayDecisionResponse} response
 * @returns {Buffer}
 */
export function encodeDecisionResponse(response: RelayDecisionResponse): Buffer {
  const reason: Buffer = truncateUtf8(response.reason, RELAY_MAX_REASON_BYTES);
  const payload: Buffer<ArrayBuffer> = Buffer.allocUnsafe(12 + reason.length);
  payload.writeUInt8(RELAY_DECIDE_RESPONSE, 0);
  payload.writeBigUInt64BE(response.id, 1);
  payload.writeUInt8(response.verdict, 9);
  payload.writeUInt16BE(reason.length, 10);
  reason.copy(payload, 12);
  return encodeFrame(payload);
}

/**
 * @param {Buffer} payload
 * @param {number} expected
 * @param {string} name
 */
function assertType(payload: Buffer, expected: number, name: string): void {
  if (payload.length === 0 || payload.readUInt8(0) !== expected) {
    throw new RelayProtocolError(`${name} payload has an unexpected message type`);
  }
}

/** Truncate on a UTF-8 character boundary, never in the middle of a code point.
 *
 * @param {string} text
 * @param {number} maxBytes
 * @returns {Buffer}
 */
function truncateUtf8(text: string, maxBytes: number): Buffer {
  const bytes: Buffer<ArrayBuffer> = Buffer.from(text, "utf8");
  if (bytes.length <= maxBytes) return bytes;
  let end: number = maxBytes;
  while ((Number(bytes[end]) & 0xc0) === 0x80) end--;
  return bytes.subarray(0, end);
}
