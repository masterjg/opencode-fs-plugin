import { describe, expect, it } from "vitest";
import * as net from "node:net";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import {
  RELAY_CONTROL_DECIDED_HISTORY,
  RelayControlServer,
} from "../../src/core/relay-control.js";
import { RELAY_HELLO, encodeFrame } from "../../src/core/relay-protocol.js";
import { makeRoot } from "../helpers.js";
import { runtimeCleanups, runtimeRoots } from "../setup-runtime.js";
import { encodeDecisionRequest } from "../relay-fixtures.js";

/** A connected control socket that surfaces length-prefixed server frames. */
interface FrameLink {
  send(bytes: Buffer): void;
  nextFrame(timeoutMs?: number): Promise<Buffer>;
  waitClosed(timeoutMs?: number): Promise<void>;
  destroy(): void;
}

/** Consumes the next buffered frame, or undefined once the link ends. */
type FrameSink = (frame: Buffer | undefined) => void;

/** A started control server together with its handshaken link. */
interface HistorySession {
  server: RelayControlServer;
  link: FrameLink;
}

/**
 * Marries a pending promise to a deadline.
 *
 * @param pending -
 * @param timeoutMs -
 * @param reason -
 * @returns
 */
async function within<T>(pending: Promise<T>, timeoutMs: number, reason: string): Promise<T> {
  return await Promise.race([
    pending,
    sleep(timeoutMs, undefined, { ref: false }).then((): never => {
      throw new Error(reason);
    }),
  ]);
}

/**
 * Turns a connected socket into a frame-aware link.
 *
 * @param socket -
 * @returns
 */
function linkFor(socket: net.Socket): FrameLink {
  const buffered: Buffer<ArrayBuffer>[] = [];
  const sinks: FrameSink[] = [];
  let carry: Buffer<ArrayBuffer> = Buffer.alloc(0);
  let ended: boolean = false;
  /** Resolves the close signal once the socket ends. */
  let signalClose: () => void = () => { return; };
  const closeSignal: Promise<void> = new Promise<void>((resolve: () => void) : void => {
    signalClose = resolve;
  });

  socket.on("data", (piece: NonSharedBuffer) : void => {
    const view: Buffer<ArrayBuffer> = Buffer.concat([carry, piece]);
    let cursor: number = 0;
    while (view.length - cursor >= 4) {
      const width: number = view.readUInt32BE(cursor);
      const stop: number = cursor + 4 + width;
      if (stop > view.length) break;
      const frame: Buffer<ArrayBuffer> = view.subarray(cursor + 4, stop);
      const sink: FrameSink | undefined = sinks.shift();
      if (sink === undefined) buffered.push(frame);
      else sink(frame);
      cursor = stop;
    }
    carry = view.subarray(cursor);
  });

  socket.on("close", () : void => {
    ended = true;
    signalClose();
    for (const sink of sinks.splice(0)) sink(undefined);
  });
  socket.on("error", () : void => { return; });

  return {
    send(bytes: Buffer): void {
      socket.write(bytes);
    },
    async nextFrame(timeoutMs: number = 2000): Promise<Buffer> {
      const cached: Buffer<ArrayBuffer> | undefined = buffered.shift();
      if (cached !== undefined) return cached;
      if (ended) throw new Error("control link closed");
      let waiter!: FrameSink;
      const frame: Promise<Buffer> = new Promise<Buffer>((resolve: (value: Buffer) => void, reject: (reason?: unknown) => void) : void => {
        waiter = (incoming: Buffer | undefined): void => {
          if (incoming === undefined) reject(new Error("control link closed"));
          else resolve(incoming);
        };
        sinks.push(waiter);
      });
      try {
        return await within(frame, timeoutMs, "timed out waiting for a control frame");
      } finally {
        const at: number = sinks.indexOf(waiter);
        if (at >= 0) sinks.splice(at, 1);
      }
    },
    async waitClosed(timeoutMs: number = 1000): Promise<void> {
      if (ended) return;
      await within(closeSignal, timeoutMs, "control link did not close");
    },
    destroy(): void {
      socket.destroy();
    },
  };
}

/**
 * Opens a fresh client link to the control socket.
 *
 * @param socketPath -
 * @returns
 */
async function connectLink(socketPath: string): Promise<FrameLink> {
  const socket: net.Socket = net.createConnection(socketPath);
  const link: FrameLink = linkFor(socket);
  await once(socket, "connect");
  return link;
}

/** A fixed protocol-v1 HELLO frame for run 7 and pid 4242. */
const HELLO_FRAME: Buffer = encodeFrame(
  Buffer.from([RELAY_HELLO, 1, 0, 0, 0, 0, 0, 0, 0, 7, 0, 0, 0x10, 0x92]),
);

/**
 * Encodes one decision request for a synthetic host.
 *
 * @param id -
 * @returns
 */
function decide(id: bigint): Buffer {
  return encodeDecisionRequest({
    resource: `h${id}.test`,
    id,
    port: 443,
    proto: 1,
  });
}

/**
 * Starts a fresh server and returns its handshaken history link.
 *
 * @param prefix -
 * @returns
 */
async function openHistorySession(prefix: string = "relay-history-"): Promise<HistorySession> {
  const baseDir: string = await makeRoot(prefix);
  runtimeRoots().push(baseDir);
  const server: RelayControlServer = new RelayControlServer({
    assertNetwork: (): Promise<void> => Promise.resolve(),
    baseDir,
    runId: 7n,
  });
  runtimeCleanups().push(async (): Promise<void> => {
    await server.close();
  });
  await server.start();
  const link: FrameLink = await connectLink(server.socketPath);
  runtimeCleanups().push((): void => link.destroy());
  link.send(HELLO_FRAME);
  await link.nextFrame();
  return { server, link };
}

/**
 * Sends a decision for every id up to count and checks each verdict.
 *
 * @param plan -
 * @returns
 */
async function runDecisions({ session, count }: { session: HistorySession; count: number }): Promise<void> {
  const batch: number = 32;
  for (let start: number = 1; start <= count; start += batch) {
    const stop: number = Math.min(start + batch - 1, count);
    for (let id: number = start; id <= stop; id++) session.link.send(decide(BigInt(id)));
    for (let id: number = start; id <= stop; id++) {
      const frame: Buffer = await session.link.nextFrame();
      expect(frame.readBigUInt64BE(1)).toBe(BigInt(id));
      expect(frame.readUInt8(9)).toBe(1);
    }
  }
  expect(session.server.pendingCount).toBe(0);
  expect(session.server.decidedCount).toBe(RELAY_CONTROL_DECIDED_HISTORY);
}

describe("RelayControlServer decision history", () : void => {
  it("stays bounded and still rejects a recent duplicate", { timeout: 30_000 }, async () : Promise<void> => {
    const { server, link }: HistorySession = await openHistorySession();
    expect(server.decidedCount).toBe(0);
    const total: number = RELAY_CONTROL_DECIDED_HISTORY + 64;
    await runDecisions({ session: { server, link }, count: total });

    link.send(decide(BigInt(total)));
    await link.waitClosed();
  });

  it("forgets ids older than the window instead of growing without bound", { timeout: 30_000 }, async () : Promise<void> => {
    const { server, link }: HistorySession = await openHistorySession();
    const total: number = 64 + RELAY_CONTROL_DECIDED_HISTORY;
    const session: HistorySession = { server, link };
    await runDecisions({ session, count: total });

    // 1n was the first decision and is now older than the retained window.
    link.send(decide(1n));
    const frame: Buffer = await link.nextFrame();
    expect(frame.readBigUInt64BE(1)).toBe(1n);
    expect(frame.readUInt8(9)).toBe(1);
    expect(server.decidedCount).toBe(RELAY_CONTROL_DECIDED_HISTORY);
  });
});
