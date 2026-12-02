import {
  RELAY_DECIDE_REQUEST,
  RELAY_MAX_RESOURCE,
  RelayProtocolError,
  encodeFrame,
  type RelayDecisionRequest,
} from "../src/core/relay-protocol.js";

/**
 * Encodes a relay permission decision request for protocol fixtures.
 *
 * @param request -
 * @returns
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
