import * as net from "node:net";
import { encodeFrame, RELAY_HELLO } from "../../src/core/relay-protocol.js";
import { magic0, magic1, magic10, magic12, magic1n, magic2n, magic3, magic4, magic4242, magic443, magic8, magic9 } from "../magic-numbers.js";
import type { Decision } from "./command-relay-support-success-state.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { encodeDecisionRequest } from "../relay-fixtures.js";
import { NO_VALUE } from "../../src/core/absent.js";
import { once } from "node:events";

/** A reader that hands out complete control frames in arrival order. */
interface FrameReader {
  take: () => Promise<Buffer>;
}

/** The two decisions recorded for the allowed and repeated flows. */
export interface RelayDecisions {
  readonly decision: Decision;
  readonly repeatDecision: Decision;
}

/**
 * Builds the client HELLO payload for one relay run.
 *
 * @param runId - Unsigned run id handed to the cage.
 * @returns The hello payload bytes.
 */
const helloFrame = (function helloFrame(runId: bigint): Buffer {
  const id: Buffer = Buffer.alloc(magic8);
  id.writeBigUInt64BE(runId);
  const port: Buffer = Buffer.alloc(magic4);
  port.writeUInt32BE(magic4242);
  return Buffer.concat([Buffer.from([RELAY_HELLO, magic1]), id, port]);
});

/**
 * Returns the total byte length of a complete length-prefixed frame.
 *
 * @param buffered - Bytes received so far.
 * @returns The frame length, or 0 while the frame is incomplete.
 */
const frameLength = (function frameLength(buffered: DeepReadonly<Buffer>): number {
  if (buffered.length < magic4) {return magic0;}
  const payload: number = buffered.readUInt32BE(magic0);
  return buffered.length > payload + magic3 ? payload + magic4 : magic0;
});

/**
 * Buffers socket chunks and dispatches whole control frames.
 *
 * @param socket - Connected control socket.
 * @returns A reader resolving in frame order.
 */
const readFrames = (function readFrames(socket: DeepReadonly<net.Socket>): FrameReader {
  const received: Buffer[] = [];
  const pending: ((payload: DeepReadonly<Buffer>) => void)[] = [];
  let buffered: Buffer = Buffer.alloc(magic0);
  socket.on("data", (chunk: DeepReadonly<Buffer>): void => {
    buffered = Buffer.concat([buffered, chunk]);
    for (let size: number = frameLength(buffered); size > magic0; size = frameLength(buffered)) {
      const frame: Buffer = buffered.subarray(magic4, size);
      buffered = buffered.subarray(size);
      const waiter: ((payload: DeepReadonly<Buffer>) => void) | undefined = pending.shift();
      if (waiter === NO_VALUE) {received.push(frame);}
      else {waiter(frame);}
    }
  });
  return {
    take: async (): Promise<Buffer> => {
      const ready: Buffer | undefined = received.shift();
      if (ready !== NO_VALUE) {return ready;}
      const deferred: PromiseWithResolvers<Buffer> = Promise.withResolvers<Buffer>();
      pending.push(deferred.resolve);
      return await deferred.promise;
    },
  };
});

/**
 * Asks the relay to decide one flow and parses the answer.
 *
 * @param frames - Reader for the control socket.
 * @param socket - Control socket to write the request to.
 * @param id - Flow id, unique per request.
 * @returns The verdict and reason the relay sent back.
 */
const decide = (async function decide(frames: DeepReadonly<FrameReader>, socket: DeepReadonly<net.Socket>, id: bigint): Promise<Decision> {
  socket.write(encodeDecisionRequest({ id, port: magic443, proto: magic1, resource: "registry.npmjs.org" }));
  const response: Buffer = await frames.take();
  const length: number = response.readUInt16BE(magic10);
  return { reason: response.subarray(magic12, magic12 + length).toString("utf8"), verdict: response.readUInt8(magic9) };
});

/**
 * Connects to the relay, performs the HELLO handshake, and reads both decisions.
 *
 * @param socketPath - Relay control socket path.
 * @param runIdText - Decimal run id handed to the cage.
 * @returns The first and repeated decisions.
 */
export const collectRelayDecisions = (async function collectRelayDecisions(socketPath: string, runIdText: string): Promise<RelayDecisions> {
  const socket: net.Socket = net.createConnection(socketPath);
  const frames: FrameReader = readFrames(socket);
  await once(socket, "connect");
  socket.write(encodeFrame(helloFrame(BigInt(runIdText))));
  await frames.take();
  const decision: Decision = await decide(frames, socket, magic1n);
  const repeatDecision: Decision = await decide(frames, socket, magic2n);
  socket.end();
  return { decision, repeatDecision };
});
