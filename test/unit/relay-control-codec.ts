import { encodeFrame, RELAY_HELLO } from "../../src/core/relay-protocol.js";
import { magic0, magic1, magic10, magic12, magic14, magic2, magic4242, magic443, magic6, magic7n, magic9 } from "../magic-numbers.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { encodeDecisionRequest } from "../relay-fixtures.js";

/**
 * Builds a client HELLO payload.
 *
 * @param runId - Run identifier the client claims.
 * @param pid - Client process id.
 * @param version - Wire version byte.
 * @returns The unencoded HELLO payload.
 */
export const helloPayload = function helloPayload(runId: bigint = magic7n, pid: number = magic4242, version: number = magic1): Buffer {
  const payload: Buffer<ArrayBuffer> = Buffer.alloc(magic14);
  payload[magic0] = RELAY_HELLO;
  payload[magic1] = version;
  payload.writeBigUInt64BE(runId, magic2);
  payload.writeUInt32BE(pid, magic10);
  return payload;
};

/**
 * Builds an encoded decision request.
 *
 * @param id - Decision id.
 * @param resource - Permission resource name.
 * @param port - Destination port.
 * @param proto - Transport protocol selector.
 * @returns The length-prefixed request frame.
 */
export const request = function request(id: bigint, resource: string, port: number = magic443, proto: typeof magic1 | typeof magic2 = magic1): Buffer {
  return encodeDecisionRequest({ id, port, proto, resource });
};

/**
 * Decodes a HELLO ACK payload.
 *
 * @param payload - Frame body without its length prefix.
 * @returns The decoded acknowledgement fields.
 */
export const parseAck = function parseAck(payload: DeepReadonly<Buffer>): { maxInflight: number; protocol: number; runId: bigint; type: number; version: number; } {
  const type: number = payload.readUInt8(magic0);
  const version: number = payload.readUInt8(magic1);
  const protocol: number = payload.readUInt32BE(magic2);
  const maxInflight: number = payload.readUInt32BE(magic6);
  const runId: bigint = payload.readBigUInt64BE(magic10);
  return { maxInflight, protocol, runId, type, version };
};

/**
 * Decodes a decision payload.
 *
 * @param payload - Frame body without its length prefix.
 * @returns The decoded verdict fields.
 */
export const parseDecision = function parseDecision(payload: DeepReadonly<Buffer>): { id: bigint; reason: string; type: number; verdict: number; } {
  const reasonLength: number = payload.readUInt16BE(magic10);
  return {
    id: payload.readBigUInt64BE(magic1),
    reason: payload.subarray(magic12, magic12 + reasonLength).toString("utf8"),
    type: payload.readUInt8(magic0),
    verdict: payload.readUInt8(magic9),
  };
};

/**
 * Encodes one frame payload.
 *
 * @param payload - Frame payload.
 * @returns The encoded frame.
 */
export const frameOf = function frameOf(payload: DeepReadonly<Buffer>): Buffer {
  return encodeFrame(payload);
};
