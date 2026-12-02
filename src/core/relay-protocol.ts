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

/**
 * Frame tags, protocol versions, payload bounds, and transport numbers.
 *
 * The resource bound is 255: a DNS name is at most 253 bytes and an IP literal
 * is far shorter. procage enforces the same bound before it asks, and the
 * server rejects an oversized resource that no permission rule could cover.
 */
const WIRE = {
  frame: { request: 1, response: 2, hello: 3, ack: 4 },
  version: { message: 1, protocol: 1 },
  bound: { frame: 4096, resource: 255, reason: 512 },
  proto: { tcp: 1, udp: 2 },
} as const;

export const {
  frame: { request: RELAY_DECIDE_REQUEST, hello: RELAY_HELLO, ack: RELAY_HELLO_ACK },
  version: { message: RELAY_MESSAGE_VERSION, protocol: RELAY_PROTOCOL_VERSION },
  bound: { frame: RELAY_MAX_FRAME, resource: RELAY_MAX_RESOURCE },
} = WIRE;

type RelayProto = (typeof WIRE.proto)[keyof typeof WIRE.proto];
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
const HELLO_ACK_HEAD: Buffer = Buffer.from([WIRE.frame.ack, WIRE.version.message, 0, 0, 0, WIRE.version.protocol]);

/**
 * @param value - Decimal port text.
 * @returns True when the text parses to a usable port number.
 */
function isPort(value: string): boolean {
  if (!PORT_TEXT.test(value)) return false;
  const port: number = Number(value);
  return port >= 1 && port <= 65535;
}

/**
 * @param host - Host name that may carry one trailing root dot.
 * @returns True when every dot-separated label is valid.
 */
function isHostName(host: string): boolean {
  const trimmed: string = host.endsWith(".") ? host.slice(0, -1) : host;
  if (trimmed.length === 0) return false;
  return trimmed.split(".").every((label: string) : boolean => HOST_LABEL.test(label));
}

/**
 * Validates a bracketed IPv6 literal, optionally followed by a port.
 *
 * @param resource - Raw bracketed resource.
 * @returns True for a valid bracketed form.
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
 * Validates a bare host name or IP literal, optionally followed by a port.
 *
 * @param resource - Raw host resource.
 * @returns True for a valid bare form.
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
 * @param resource - Resource string from a DECIDE_REQ payload.
 * @returns True when the resource is safe to hand to the permission layer.
 */
function isRelayResource(resource: string): boolean {
  if (resource.startsWith("[")) return isBracketedResource(resource);
  if (resource.includes("[") || resource.includes("]")) return false;
  return isHostResource(resource);
}

/**
 * Rejects a payload length outside the frame bound.
 *
 * @param length - Payload length in bytes.
 * @returns Nothing; an out-of-range length throws.
 */
function assertFrameLength(length: number): void {
  if (length === 0 || length > RELAY_MAX_FRAME) {
    throw new RelayProtocolError(`relay frame length out of range: ${String(length)}`);
  }
}

/**
 * Wrap one payload in the length prefix.
 *
 * @param payload - Payload bytes.
 * @returns The framed payload.
 */
export function encodeFrame(payload: Buffer): Buffer {
  assertFrameLength(payload.length);
  const frame: Buffer<ArrayBuffer> = Buffer.allocUnsafe(4 + payload.length);
  frame.writeUInt32BE(payload.length, 0);
  payload.copy(frame, 4);
  return frame;
}

/**
 * Read and validate the length prefix from a complete 4-byte header.
 *
 * @param header - First four bytes of a frame.
 * @returns The payload length that follows.
 */
export function readFrameLength(header: Buffer): number {
  if (header.length < 4) {
    throw new RelayProtocolError("relay frame header is incomplete");
  }
  const length: number = header.readUInt32BE(0);
  assertFrameLength(length);
  return length;
}

/**
 * Incremental frame parser. A socket may deliver a header or payload in any
 * number of chunks, and several frames may arrive in one chunk.
 */
export class RelayFrameReader {
  private buffer: Buffer = Buffer.alloc(0);

  /**
   * @param chunk - Bytes just read from the socket.
   * @returns Every frame that is now complete, in arrival order.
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
 * Decodes the fixed-size HELLO frame that opens a control connection. The
 * version byte must match the envelope version this build speaks.
 *
 * @param payload - Complete HELLO payload.
 * @returns The announced version, run id, and pid.
 */
export function decodeHello(payload: Buffer): RelayHello {
  if (payload.length === 0 || payload.readUInt8(0) !== RELAY_HELLO) {
    throw new RelayProtocolError("HELLO payload has an unexpected message type");
  }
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
 * @param runId - Run id echoed from HELLO.
 * @param maxInflight - Concurrent decisions the client may have in flight.
 * @returns The framed HELLO_ACK payload.
 */
export function encodeHelloAck(runId: bigint, maxInflight: number): Buffer {
  const payload: Buffer<ArrayBuffer> = Buffer.allocUnsafe(18);
  HELLO_ACK_HEAD.copy(payload, 0);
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
 * @param payload - DECIDE_REQ payload.
 * @returns Offsets of the id, resource, port, and protocol fields.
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
 * @param resource - Decoded resource string.
 * @returns True when any character is whitespace or a control code.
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
 * @param payload - DECIDE_REQ payload.
 * @param layout - Validated field offsets.
 * @returns The validated resource string.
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
 * Decodes a relay permission decision request.
 *
 * @remarks
 * The header is validated before any resource text is decoded, so a malformed
 * length can never make the reader see a frame it cannot parse.
 *
 * @param payload - Complete DECIDE_REQ payload.
 * @returns The validated id, resource, port, and transport protocol.
 */
export function decodeDecisionRequest(payload: Buffer): RelayDecisionRequest {
  const type: number = payload.length === 0 ? -1 : payload.readUInt8(0);
  if (type !== RELAY_DECIDE_REQUEST) {
    throw new RelayProtocolError("DECIDE_REQ payload has an unexpected message type");
  }
  const layout: DecisionLayout = decodeDecisionHeader(payload);
  const port: number = payload.readUInt16BE(layout.portOffset);
  if (port === 0) {
    throw new RelayProtocolError("DECIDE_REQ port is zero");
  }
  const proto: number = payload.readUInt8(layout.protoOffset);
  if (proto !== WIRE.proto.tcp && proto !== WIRE.proto.udp) {
    throw new RelayProtocolError(`unsupported DECIDE_REQ protocol: ${String(proto)}`);
  }
  return {
    id: layout.id,
    resource: decodeDecisionResource(payload, layout),
    port,
    proto,
  };
}

/**
 * Encodes a relay permission decision response.
 *
 * @param response - Decision id, verdict, and diagnostic reason.
 * @returns The framed DECIDE_RESP payload.
 */
export function encodeDecisionResponse(response: RelayDecisionResponse): Buffer {
  const reason: Buffer = truncateUtf8(response.reason, WIRE.bound.reason);
  const payload: Buffer<ArrayBuffer> = Buffer.allocUnsafe(12 + reason.length);
  payload.writeUInt8(WIRE.frame.response, 0);
  payload.writeBigUInt64BE(response.id, 1);
  payload.writeUInt8(response.verdict, 9);
  payload.writeUInt16BE(reason.length, 10);
  reason.copy(payload, 12);
  return encodeFrame(payload);
}

/**
 * Truncate on a UTF-8 character boundary, never in the middle of a code point.
 *
 * @param text - Diagnostic reason text.
 * @param maxBytes - Maximum bytes to keep.
 * @returns The truncated UTF-8 bytes.
 */
function truncateUtf8(text: string, maxBytes: number): Buffer {
  const bytes: Buffer<ArrayBuffer> = Buffer.from(text, "utf8");
  if (bytes.length <= maxBytes) return bytes;
  let end: number = maxBytes;
  while ((Number(bytes[end]) & 0xc0) === 0x80) end--;
  return bytes.subarray(0, end);
}
