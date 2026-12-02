import { describe, expect, it } from "vitest";
import {
  RELAY_DECIDE_REQUEST,
  RELAY_HELLO,
  RELAY_HELLO_ACK,
  RELAY_MAX_FRAME,
  RELAY_MAX_RESOURCE,
  RELAY_MESSAGE_VERSION,
  RELAY_PROTOCOL_VERSION,
  RelayFrameReader,
  RelayProtocolError,
  decodeDecisionRequest,
  decodeHello,
  encodeDecisionResponse,
  encodeFrame,
  encodeHelloAck,
  readFrameLength,
  type RelayDecisionRequest,
} from "../../src/core/relay-protocol.js";
import { encodeDecisionRequest } from "../relay-fixtures.js";

/** One named relay protocol test. */
interface RelayCase {
  readonly name: string;
  readonly run: () => void;
}

/**
 * Builds a client HELLO payload.
 *
 * @param args - optional run identifier, client process identifier and version.
 * @returns the 14-byte HELLO payload.
 */
function helloPayload(...args: readonly [bigint?, number?, number?]): Buffer {
  const [runId = 7n, pid = 4242, version = RELAY_MESSAGE_VERSION] = args;
  const run: Buffer<ArrayBuffer> = Buffer.alloc(8);
  run.writeBigUInt64BE(runId);
  const processId: Buffer<ArrayBuffer> = Buffer.alloc(4);
  processId.writeUInt32BE(pid);
  return Buffer.concat([Buffer.from([RELAY_HELLO, version]), run, processId]);
}

/**
 * Reads a frame payload and checks its length prefix.
 *
 * @param frame - complete frame.
 * @returns the payload after the length prefix.
 */
function payloadOf(frame: Buffer): Buffer {
  const payload: Buffer = frame.subarray(4);
  expect(frame.readUInt32BE(0)).toBe(payload.length);
  return payload;
}

/**
 * Decodes the fields of a HELLO ACK frame.
 *
 * @param frame - complete HELLO ACK frame.
 * @returns type, envelope version, protocol version, inflight bound and run id.
 */
function ackFields(frame: Buffer): [number, number, number, number, bigint] {
  const payload: Buffer = payloadOf(frame);
  return [payload.readUInt8(0), payload.readUInt8(1), payload.readUInt32BE(2), payload.readUInt32BE(6), payload.readBigUInt64BE(10)];
}

/**
 * Decodes the fields of a DECIDE_RESP frame.
 *
 * @param frame - complete decision response frame.
 * @returns type, id, verdict and reason.
 */
function decisionFields(frame: Buffer): [number, bigint, number, string] {
  const payload: Buffer = payloadOf(frame);
  const end: number = 12 + payload.readUInt16BE(10);
  return [payload.readUInt8(0), payload.readBigUInt64BE(1), payload.readUInt8(9), payload.subarray(12, end).toString("utf8")];
}

/**
 * Asserts that a relay operation throws a protocol error.
 *
 * @param run - operation expected to fail.
 * @param message - optional expected message pattern.
 */
function expectRelayFailure(run: () => unknown, message?: RegExp): void {
  let error: unknown;
  try {
    run();
  } catch (caught: unknown) {
    error = caught;
  }
  expect(error).toBeInstanceOf(RelayProtocolError);
  if (message !== undefined) {
    expect(String(error)).toMatch(message);
  }
}

/**
 * Builds one relay test row.
 *
 * @param name - test name.
 * @param run - test body.
 * @returns the case row.
 */
function relayCase(name: string, run: () => void): RelayCase {
  return { name, run };
}

const RELAY_CASES: readonly RelayCase[] = [
  relayCase("wraps and validates frame lengths", () : void => {
    const frame: Buffer = encodeFrame(Buffer.from([1, 2, 3]));
    expect(frame.readUInt32BE(0)).toBe(3);
    expect(frame.subarray(4)).toEqual(Buffer.from([1, 2, 3]));
    const headers: [Buffer, number][] = [[frame.subarray(0, 4), 3], [Buffer.from([0, 0, 0x10, 0x00]), RELAY_MAX_FRAME]];
    for (const [header, expectedLength] of headers) expect(readFrameLength(header)).toBe(expectedLength);
    const rejects: (() => unknown)[] = [() : Buffer => encodeFrame(Buffer.alloc(0)), () : Buffer => encodeFrame(Buffer.alloc(RELAY_MAX_FRAME + 1)), () : number => readFrameLength(Buffer.alloc(3)), () : number => readFrameLength(Buffer.from([0, 0, 0, 0])), () : number => readFrameLength(Buffer.from([0, 0, 0x10, 0x01]))];
    for (const run of rejects) expectRelayFailure(run);
  }),
  relayCase("decodes HELLO and encodes HELLO_ACK", () : void => {
    const hello: { version: number; runId: bigint; pid: number; } = decodeHello(helloPayload(9n, 123));
    expect(hello).toEqual({ version: 1, runId: 9n, pid: 123 });
    expect(ackFields(encodeHelloAck(9n, 8))).toEqual([RELAY_HELLO_ACK, RELAY_MESSAGE_VERSION, RELAY_PROTOCOL_VERSION, 8, 9n]);
  }),
  relayCase("rejects malformed HELLO payloads", () : void => {
    const payloads: Buffer[] = [Buffer.alloc(0), Buffer.from([2, 1, 0]), helloPayload().subarray(0, 13), Buffer.concat([helloPayload(), Buffer.from([0])]), helloPayload(7n, 1, 2)];
    for (const payload of payloads) expectRelayFailure(() : { version: number; runId: bigint; pid: number; } => decodeHello(payload));
  }),
  relayCase("round-trips DECIDE_REQ", () : void => {
    const request: RelayDecisionRequest = { id: 0xffff_ffff_ffff_ffffn, resource: "example.com", port: 443, proto: 1 };
    const payload: Buffer = encodeDecisionRequest(request).subarray(4);
    expect(payload.readUInt8(0)).toBe(RELAY_DECIDE_REQUEST);
    expect(decodeDecisionRequest(payload)).toEqual(request);
    const udpFrame: Buffer = encodeDecisionRequest({ id: 1n, resource: "::1", port: 53, proto: 2 });
    const udp: RelayDecisionRequest = decodeDecisionRequest(udpFrame.subarray(4));
    expect([udp.id, udp.resource, udp.port, udp.proto]).toEqual([1n, "::1", 53, 2]);
    const unencodable: RelayDecisionRequest[] = [{ id: 1n, resource: "", port: 443, proto: 1 }, { id: 1n, resource: "a".repeat(RELAY_MAX_RESOURCE + 1), port: 443, proto: 1 }];
    unencodable.forEach((bad: RelayDecisionRequest) : void => expectRelayFailure(() : Buffer => encodeDecisionRequest(bad)));
  }),
  relayCase("accepts a resource at the relay's bound and rejects one past it", () : void => {
    const bound: number = RELAY_MAX_RESOURCE;
    const longest: string = "a".repeat(bound);
    const frame: Buffer = encodeDecisionRequest({ id: 1n, resource: longest, port: 443, proto: 1 }).subarray(4);
    expect(decodeDecisionRequest(frame).resource).toBe(longest);
    const lengths: number[] = [RELAY_MAX_RESOURCE + 1, 0];
    for (const length of lengths) {
      const payload: Buffer = Buffer.from(frame);
      payload.writeUInt16BE(length, 9);
      expectRelayFailure(() : RelayDecisionRequest => decodeDecisionRequest(payload), /resource length out of range/);
    }
  }),
  relayCase("rejects malformed DECIDE_REQ payloads", () : void => {
    const valid: Buffer = encodeDecisionRequest({ id: 5n, resource: "example.com", port: 443, proto: 1 }).subarray(4);
    const longResource: Buffer = Buffer.from(valid);
    longResource.writeUInt16BE(99, 9);
    const typeOnly: Buffer = Buffer.alloc(14);
    typeOnly.writeUInt8(RELAY_DECIDE_REQUEST, 0);
    const forbidden: Buffer = encodeDecisionRequest({ id: 1n, resource: "bad host", port: 443, proto: 1 }).subarray(4);
    const invalidUtf8: Buffer = Buffer.alloc(15);
    invalidUtf8.writeUInt8(RELAY_DECIDE_REQUEST, 0);
    invalidUtf8.writeUInt16BE(1, 9);
    invalidUtf8.writeUInt8(0xff, 11);
    invalidUtf8.writeUInt16BE(443, 12);
    invalidUtf8.writeUInt8(1, 14);
    const short: Buffer = encodeDecisionRequest({ id: 1n, resource: "a", port: 1, proto: 1 }).subarray(4);
    const zeroPort: Buffer = Buffer.from(short);
    zeroPort.writeUInt16BE(0, 12);
    const badProto: Buffer = Buffer.from(short);
    badProto.writeUInt8(3, 14);
    const malformed: Buffer[] = [Buffer.alloc(0), Buffer.from([2, 0]), valid.subarray(0, 10), longResource, Buffer.concat([valid, Buffer.from([0])]), typeOnly, forbidden, invalidUtf8, zeroPort, badProto];
    for (const payload of malformed) expectRelayFailure(() : RelayDecisionRequest => decodeDecisionRequest(payload));
  }),
  relayCase("encodes DECIDE_RESP and truncates long reasons on character boundaries", () : void => {
    const allowed: Buffer = encodeDecisionResponse({ id: 3n, verdict: 1, reason: "allowed" });
    expect(decisionFields(allowed)).toEqual([2, 3n, 1, "allowed"]);
    const empty: Buffer = encodeDecisionResponse({ id: 4n, verdict: 0, reason: "" });
    expect(decisionFields(empty)[3]).toBe("");
    const ascii: string = decisionFields(encodeDecisionResponse({ id: 5n, verdict: 0, reason: "x".repeat(4096) }))[3];
    expect(ascii).toHaveLength(512);
    const euro: string = decisionFields(encodeDecisionResponse({ id: 6n, verdict: 0, reason: "€".repeat(1024) }))[3];
    expect(Buffer.byteLength(euro, "utf8")).toBeLessThanOrEqual(512);
    expect(euro).toBe("€".repeat(170));
  }),
  relayCase("assembles partial and coalesced frames", () : void => {
    const first: Buffer = encodeFrame(Buffer.from([RELAY_DECIDE_REQUEST, 1, 2, 3]));
    const second: Buffer = encodeFrame(Buffer.from([RELAY_DECIDE_REQUEST, 4, 5]));
    const reader: RelayFrameReader = new RelayFrameReader();
    const chunks: [Buffer, Buffer[]][] = [[first.subarray(0, 2), []], [first.subarray(2, 4), []], [first.subarray(4, 5), []], [first.subarray(5), [Buffer.from([RELAY_DECIDE_REQUEST, 1, 2, 3])]], [Buffer.concat([second, second]), [Buffer.from([RELAY_DECIDE_REQUEST, 4, 5]), Buffer.from([RELAY_DECIDE_REQUEST, 4, 5])]]];
    for (const [chunk, frames] of chunks) expect(reader.push(chunk)).toEqual(frames);
    const invalidHeaders: Buffer[] = [Buffer.from([0, 0, 0, 0]), Buffer.from([0, 0, 0x10, 0x01])];
    for (const header of invalidHeaders) expectRelayFailure(() : Buffer[] => reader.push(header));
  }),
];

describe("relay protocol", () : void => {
  RELAY_CASES.forEach((item: RelayCase) : void => it(item.name, item.run));
});
