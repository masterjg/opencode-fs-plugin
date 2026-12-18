import { BYTE_MAX, FOUR, NUMBER_512, ONE, PAGE_SIZE, THREE, TWO } from "./numbers.js";

/**
 * Frame tags, protocol versions, payload bounds, and transport numbers.
 *
 * The resource bound is 255: a DNS name is at most 253 bytes and an IP literal
 * is far shorter. procage enforces the same bound before it asks, and the
 * server rejects an oversized resource that no permission rule could cover.
 */
export const WIRE = <const>({
  bound: { frame: PAGE_SIZE, reason: NUMBER_512, resource: BYTE_MAX },
  frame: { ack: FOUR, hello: THREE, request: ONE, response: TWO },
  proto: { tcp: ONE, udp: TWO },
  version: { message: ONE, protocol: ONE },
});

export const {
  frame: { request: RELAY_DECIDE_REQUEST, hello: RELAY_HELLO },
  version: { message: RELAY_MESSAGE_VERSION },
  bound: { frame: RELAY_MAX_FRAME, resource: RELAY_MAX_RESOURCE },
} = WIRE;

export type RelayProto = (typeof WIRE.proto)[keyof typeof WIRE.proto];
export type RelayVerdict = 0 | 1;

export interface RelayHello {
  readonly pid: number;
  readonly runId: bigint;
  readonly version: number;
}

export interface RelayDecisionRequest {
  readonly id: bigint;
  readonly port: number;
  readonly proto: RelayProto;
  readonly resource: string;
}

export interface RelayDecisionResponse {
  readonly id: bigint;
  readonly reason: string;
  readonly verdict: RelayVerdict;
}

export { RelayProtocolError } from "./relay-errors.js";
