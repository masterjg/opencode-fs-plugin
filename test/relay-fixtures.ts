import {
  encodeFrame,
  RELAY_DECIDE_REQUEST,
  RELAY_MAX_RESOURCE,
  type RelayDecisionRequest,
  RelayProtocolError,
} from "../src/core/relay-protocol.js";
import { magic0, magic1, magic11, magic13, magic14, magic9 } from "./magic-numbers.js";

/**
 * Encodes a relay permission decision request for protocol fixtures.
 *
 * @param request -
 * @returns
 */
export const encodeDecisionRequest = function encodeDecisionRequest(request: RelayDecisionRequest): Buffer {
  const resource: Buffer<ArrayBuffer> = Buffer.from(request.resource, "utf8");
  if (resource.length === magic0 || resource.length > RELAY_MAX_RESOURCE) {
    throw new RelayProtocolError(`DECIDE_REQ resource length out of range: ${String(resource.length)}`);
  }
  const payload: Buffer<ArrayBuffer> = Buffer.allocUnsafe(magic14 + resource.length);
  payload.writeUInt8(RELAY_DECIDE_REQUEST, magic0);
  payload.writeBigUInt64BE(request.id, magic1);
  payload.writeUInt16BE(resource.length, magic9);
  resource.copy(payload, magic11);
  payload.writeUInt16BE(request.port, magic11 + resource.length);
  payload.writeUInt8(request.proto, magic13 + resource.length);
  return encodeFrame(payload);
};
