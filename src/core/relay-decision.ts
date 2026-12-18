import { FOURTEEN, NEGATIVE_ONE, NINE, ONE, TEN, TWELVE, TWO, ZERO } from "./numbers.js";
import { hasForbiddenResourceChar, isRelayResource } from "./relay-validate.js";
import { HEX_80, HEX_C0 } from "./numbers-base.js";
import { RELAY_DECIDE_REQUEST, RELAY_MAX_RESOURCE, type RelayDecisionRequest, type RelayDecisionResponse, type RelayProto, WIRE } from "./relay-wire.js";
import type { DeepReadonly } from "./readonly.js";
import { encodeFrame } from "./relay-frames.js";
import { RelayProtocolError } from "./relay-errors.js";

const UTF8: InstanceType<typeof TextDecoder> = new TextDecoder("utf-8", { fatal: true });
/** Field offsets of a validated DECIDE_REQ payload. */
interface DecisionLayout {
  readonly id: bigint;
  readonly portOffset: number;
  readonly protoOffset: number;
  readonly resourceStart: number;
}

/**
 * Validates the DECIDE_REQ header and returns its field layout.
 *
 * @param payload - DECIDE_REQ payload.
 * @returns Offsets of the id, resource, port, and protocol fields.
 */
const decodeDecisionHeader = function decodeDecisionHeader(payload: DeepReadonly<Buffer>): DecisionLayout {
  if (payload.length < FOURTEEN) {
    throw new RelayProtocolError(`DECIDE_REQ payload length is ${String(payload.length)}, expected at least 14`);
  }

  const resourceLength: number = payload.readUInt16BE(NINE);
  if (resourceLength === ZERO || resourceLength > RELAY_MAX_RESOURCE) {
    throw new RelayProtocolError(`DECIDE_REQ resource length out of range: ${String(resourceLength)}`);
  }
  const resourceStart: number = 11;
  const portOffset: number = resourceStart + resourceLength;
  const protoOffset: number = portOffset + TWO;
  if (payload.length !== protoOffset + ONE) {
    throw new RelayProtocolError("DECIDE_REQ length does not match its resource length");
  }
  return {
    id: payload.readBigUInt64BE(ONE),
    portOffset,
    protoOffset,
    resourceStart,
  };
};

/**
 * Decodes and validates the DECIDE_REQ resource.
 *
 * @param payload - DECIDE_REQ payload.
 * @param layout - Validated field offsets.
 * @returns The validated resource string.
 */
const decodeDecisionResource = function decodeDecisionResource(payload: DeepReadonly<Buffer>, layout: DecisionLayout): string {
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
};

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
export const decodeDecisionRequest = function decodeDecisionRequest(payload: DeepReadonly<Buffer>): RelayDecisionRequest {
  const type: number = payload.length === ZERO ? NEGATIVE_ONE : payload.readUInt8(ZERO);
  if (type !== RELAY_DECIDE_REQUEST) {
    throw new RelayProtocolError("DECIDE_REQ payload has an unexpected message type");
  }
  const layout: DecisionLayout = decodeDecisionHeader(payload);
  const port: number = payload.readUInt16BE(layout.portOffset);
  if (port === ZERO) {
    throw new RelayProtocolError("DECIDE_REQ port is zero");
  }
  const protoValue: number = payload.readUInt8(layout.protoOffset);
  if (protoValue !== WIRE.proto.tcp && protoValue !== WIRE.proto.udp) {
    throw new RelayProtocolError(`unsupported DECIDE_REQ protocol: ${String(protoValue)}`);
  }
  const proto: RelayProto = protoValue;
  return {
    id: layout.id,
    port,
    proto,
    resource: decodeDecisionResource(payload, layout),
  };
};
/**
 * Truncate on a UTF-8 character boundary, never in the middle of a code point.
 *
 * @param text - Diagnostic reason text.
 * @param maxBytes - Maximum bytes to keep.
 * @returns The truncated UTF-8 bytes.
 */
const truncateUtf8 = function truncateUtf8(text: string, maxBytes: number): Buffer {
  const bytes: Buffer<ArrayBuffer> = Buffer.from(text, "utf8");
  if (bytes.length <= maxBytes) {return bytes;}
  let end: number = maxBytes;
  while (end > ZERO) {
    const byte: number = Number(bytes[end]);
    if (byte < HEX_80 || byte >= HEX_C0) {break;}
    end -= ONE;
  }
  return bytes.subarray(ZERO, end);
};

/**
 * Encodes a relay permission decision response.
 *
 * @param response - Decision id, verdict, and diagnostic reason.
 * @returns The framed DECIDE_RESP payload.
 */
export const encodeDecisionResponse = function encodeDecisionResponse(response: RelayDecisionResponse): Buffer {
  const reason: Buffer = truncateUtf8(response.reason, WIRE.bound.reason);
  const payload: Buffer<ArrayBuffer> = Buffer.allocUnsafe(TWELVE + reason.length);
  payload.writeUInt8(WIRE.frame.response, ZERO);
  payload.writeBigUInt64BE(response.id, ONE);
  payload.writeUInt8(response.verdict, NINE);
  payload.writeUInt16BE(reason.length, TEN);
  reason.copy(payload, TWELVE);
  return encodeFrame(payload);
};
