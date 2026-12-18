import {
  decodeDecisionRequest,
  decodeHello,
  encodeDecisionResponse,
  encodeFrame,
  encodeHelloAck,
  readFrameLength,
  RELAY_DECIDE_REQUEST,
  RELAY_HELLO,
  RELAY_MAX_FRAME,
  RELAY_MAX_RESOURCE,
  RELAY_MESSAGE_VERSION,
  type RelayDecisionRequest,
  RelayFrameReader,
  RelayProtocolError,
} from "../../src/core/relay-protocol.js";
import { describe, expect, it } from "vitest";
import { magic0, magic0x00, magic0x01, magic0x10, magic0xff, magic0xffffffffffffffffn, magic1, magic10, magic1024, magic11, magic12, magic123, magic13, magic14, magic15, magic170, magic1n, magic2, magic3, magic3n, magic4, magic4096, magic4242, magic443, magic4n, magic5, magic512, magic53, magic5n, magic6, magic6n, magic7n, magic8, magic9, magic99, magic9n } from "../magic-numbers.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { encodeDecisionRequest } from "../relay-fixtures.js";
import { errorOf } from "../values.js";
import { NO_VALUE } from "../../src/core/absent.js";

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
const helloPayload = function helloPayload(...args: readonly [bigint?, number?, number?]): Buffer {
  const [runId = magic7n, pid = magic4242, version = RELAY_MESSAGE_VERSION] = args;
  const run: Buffer<ArrayBuffer> = Buffer.alloc(magic8);
  run.writeBigUInt64BE(runId);
  const processId: Buffer<ArrayBuffer> = Buffer.alloc(magic4);
  processId.writeUInt32BE(pid);
  return Buffer.concat([Buffer.from([RELAY_HELLO, version]), run, processId]);
};

/**
 * Reads a frame payload and checks its length prefix.
 *
 * @param frame - complete frame.
 * @returns the payload after the length prefix.
 */
const payloadOf = function payloadOf(frame: DeepReadonly<Buffer>): Buffer {
  const payload: Buffer = frame.subarray(magic4);
  expect(frame.readUInt32BE(magic0)).toBe(payload.length);
  return payload;
};

/**
 * Decodes the fields of a HELLO ACK frame.
 *
 * @param frame - complete HELLO ACK frame.
 * @returns type, envelope version, protocol version, inflight bound and run id.
 */
const ackFields = function ackFields(frame: DeepReadonly<Buffer>): [number, number, number, number, bigint] {
  const payload: Buffer = payloadOf(frame);
  return [payload.readUInt8(magic0), payload.readUInt8(magic1), payload.readUInt32BE(magic2), payload.readUInt32BE(magic6), payload.readBigUInt64BE(magic10)];
};

/**
 * Decodes the fields of a DECIDE_RESP frame.
 *
 * @param frame - complete decision response frame.
 * @returns type, id, verdict and reason.
 */
const decisionFields = function decisionFields(frame: DeepReadonly<Buffer>): [number, bigint, number, string] {
  const payload: Buffer = payloadOf(frame);
  const end: number = magic12 + payload.readUInt16BE(magic10);
  return [payload.readUInt8(magic0), payload.readBigUInt64BE(magic1), payload.readUInt8(magic9), payload.subarray(magic12, end).toString("utf8")];
};

/**
 * Asserts that a relay operation throws a protocol error.
 *
 * @param run - operation expected to fail.
 * @param message - optional expected message pattern.
 */
const expectRelayFailure = function expectRelayFailure(run: () => unknown, message?: DeepReadonly<RegExp>): void {
  let error: unknown;
  try {
    run();
  } catch (caught: unknown) {
    error = caught;
  }
  expect(error).toBeInstanceOf(RelayProtocolError);
  if (message !== NO_VALUE) {
    expect(errorOf(error).message).toMatch(message);
  }
};

/**
 * Builds one relay test row.
 *
 * @param name - test name.
 * @param run - test body.
 * @returns the case row.
 */
const relayCase = function relayCase(name: string, run: () => void): RelayCase {
  return { name, run };
};

const RELAY_CASES: readonly RelayCase[] = [
  relayCase("wraps and validates frame lengths", () : void => {
    const frame: Buffer = encodeFrame(Buffer.from([magic1, magic2, magic3]));
    expect(frame.readUInt32BE(magic0)).toBe(magic3);
    expect(frame.subarray(magic4)).toEqual(Buffer.from([magic1, magic2, magic3]));
    const headers: [Buffer, number][] = [[frame.subarray(magic0, magic4), magic3], [Buffer.from([magic0, magic0, magic0x10, magic0x00]), RELAY_MAX_FRAME]];
    for (const [header, expectedLength] of headers) {expect(readFrameLength(header)).toBe(expectedLength);}
    const rejects: (() => unknown)[] = [() : Buffer => encodeFrame(Buffer.alloc(magic0)), () : Buffer => encodeFrame(Buffer.alloc(RELAY_MAX_FRAME + magic1)), () : number => readFrameLength(Buffer.alloc(magic3)), () : number => readFrameLength(Buffer.from([magic0, magic0, magic0, magic0])), () : number => readFrameLength(Buffer.from([magic0, magic0, magic0x10, magic0x01]))];
    for (const run of rejects) {expectRelayFailure(run);}
  }),
  relayCase("decodes HELLO and encodes HELLO_ACK", () : void => {
    const hello: { pid: number; runId: bigint; version: number; } = decodeHello(helloPayload(magic9n, magic123));
    expect(hello).toEqual({ pid: magic123, runId: magic9n, version: magic1 });
    expect(ackFields(encodeHelloAck(magic9n, magic8))).toEqual([magic4, RELAY_MESSAGE_VERSION, magic1, magic8, magic9n]);
  }),
  relayCase("rejects malformed HELLO payloads", () : void => {
    const payloads: Buffer[] = [Buffer.alloc(magic0), Buffer.from([magic2, magic1, magic0]), helloPayload().subarray(magic0, magic13), Buffer.concat([helloPayload(), Buffer.from([magic0])]), helloPayload(magic7n, magic1, magic2)];
    for (const payload of payloads) {expectRelayFailure(() : { pid: number; runId: bigint; version: number; } => decodeHello(payload));}
  }),
  relayCase("round-trips DECIDE_REQ", () : void => {
    const request: RelayDecisionRequest = { id: magic0xffffffffffffffffn, port: magic443, proto: magic1, resource: "example.com" };
    const payload: Buffer = encodeDecisionRequest(request).subarray(magic4);
    expect(payload.readUInt8(magic0)).toBe(RELAY_DECIDE_REQUEST);
    expect(decodeDecisionRequest(payload)).toEqual(request);
    const udpFrame: Buffer = encodeDecisionRequest({ id: magic1n, port: magic53, proto: magic2, resource: "::1" });
    const udp: RelayDecisionRequest = decodeDecisionRequest(udpFrame.subarray(magic4));
    expect([udp.id, udp.resource, udp.port, udp.proto]).toEqual([magic1n, "::1", magic53, magic2]);
    const unencodable: RelayDecisionRequest[] = [{ id: magic1n, port: magic443, proto: magic1, resource: "" }, { id: magic1n, port: magic443, proto: magic1, resource: "a".repeat(RELAY_MAX_RESOURCE + magic1) }];
    unencodable.forEach((bad: RelayDecisionRequest) : void => { expectRelayFailure(() : Buffer => encodeDecisionRequest(bad)); });
  }),
  relayCase("accepts a resource at the relay's bound and rejects one past it", () : void => {
    const bound: number = RELAY_MAX_RESOURCE;
    const longest: string = "a".repeat(bound);
    const frame: Buffer = encodeDecisionRequest({ id: magic1n, port: magic443, proto: magic1, resource: longest }).subarray(magic4);
    expect(decodeDecisionRequest(frame).resource).toBe(longest);
    const lengths: number[] = [RELAY_MAX_RESOURCE + magic1, magic0];
    for (const length of lengths) {
      const payload: Buffer = Buffer.from(frame);
      payload.writeUInt16BE(length, magic9);
      expectRelayFailure(() : RelayDecisionRequest => decodeDecisionRequest(payload), /resource length out of range/u);
    }
  }),
  relayCase("rejects malformed DECIDE_REQ payloads", () : void => {
    const valid: Buffer = encodeDecisionRequest({ id: magic5n, port: magic443, proto: magic1, resource: "example.com" }).subarray(magic4);
    const longResource: Buffer = Buffer.from(valid);
    longResource.writeUInt16BE(magic99, magic9);
    const typeOnly: Buffer = Buffer.alloc(magic14);
    typeOnly.writeUInt8(RELAY_DECIDE_REQUEST, magic0);
    const forbidden: Buffer = encodeDecisionRequest({ id: magic1n, port: magic443, proto: magic1, resource: "bad host" }).subarray(magic4);
    const invalidUtf8: Buffer = Buffer.alloc(magic15);
    invalidUtf8.writeUInt8(RELAY_DECIDE_REQUEST, magic0);
    invalidUtf8.writeUInt16BE(magic1, magic9);
    invalidUtf8.writeUInt8(magic0xff, magic11);
    invalidUtf8.writeUInt16BE(magic443, magic12);
    invalidUtf8.writeUInt8(magic1, magic14);
    const short: Buffer = encodeDecisionRequest({ id: magic1n, port: magic1, proto: magic1, resource: "a" }).subarray(magic4);
    const zeroPort: Buffer = Buffer.from(short);
    zeroPort.writeUInt16BE(magic0, magic12);
    const badProto: Buffer = Buffer.from(short);
    badProto.writeUInt8(magic3, magic14);
    const malformed: Buffer[] = [Buffer.alloc(magic0), Buffer.from([magic2, magic0]), valid.subarray(magic0, magic10), longResource, Buffer.concat([valid, Buffer.from([magic0])]), typeOnly, forbidden, invalidUtf8, zeroPort, badProto];
    for (const payload of malformed) {expectRelayFailure(() : RelayDecisionRequest => decodeDecisionRequest(payload));}
  }),
  relayCase("encodes DECIDE_RESP and truncates long reasons on character boundaries", () : void => {
    const allowed: Buffer = encodeDecisionResponse({ id: magic3n, reason: "allowed", verdict: magic1 });
    expect(decisionFields(allowed)).toEqual([magic2, magic3n, magic1, "allowed"]);
    const empty: Buffer = encodeDecisionResponse({ id: magic4n, reason: "", verdict: magic0 });
    expect(decisionFields(empty)[magic3]).toBe("");
    const ascii: string = decisionFields(encodeDecisionResponse({ id: magic5n, reason: "x".repeat(magic4096), verdict: magic0 }))[magic3];
    expect(ascii).toHaveLength(magic512);
    const euro: string = decisionFields(encodeDecisionResponse({ id: magic6n, reason: "€".repeat(magic1024), verdict: magic0 }))[magic3];
    expect(Buffer.byteLength(euro, "utf8")).toBeLessThanOrEqual(magic512);
    expect(euro).toBe("€".repeat(magic170));
  }),
  relayCase("assembles partial and coalesced frames", () : void => {
    const first: Buffer = encodeFrame(Buffer.from([RELAY_DECIDE_REQUEST, magic1, magic2, magic3]));
    const second: Buffer = encodeFrame(Buffer.from([RELAY_DECIDE_REQUEST, magic4, magic5]));
    const reader: RelayFrameReader = new RelayFrameReader();
    const chunks: [Buffer, Buffer[]][] = [[first.subarray(magic0, magic2), []], [first.subarray(magic2, magic4), []], [first.subarray(magic4, magic5), []], [first.subarray(magic5), [Buffer.from([RELAY_DECIDE_REQUEST, magic1, magic2, magic3])]], [Buffer.concat([second, second]), [Buffer.from([RELAY_DECIDE_REQUEST, magic4, magic5]), Buffer.from([RELAY_DECIDE_REQUEST, magic4, magic5])]]];
    for (const [chunk, frames] of chunks) {expect(reader.push(chunk)).toEqual(frames);}
    const invalidHeaders: Buffer[] = [Buffer.from([magic0, magic0, magic0, magic0]), Buffer.from([magic0, magic0, magic0x10, magic0x01])];
    for (const header of invalidHeaders) {expectRelayFailure(() : Buffer[] => reader.push(header));}
  }),
];

describe("relay protocol", () : void => {
  RELAY_CASES.forEach((item: RelayCase) : void => { it(item.name, item.run); });
});
