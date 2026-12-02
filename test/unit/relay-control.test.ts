import { describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as net from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { once } from "node:events";
import {
  RelayControlServer,
  RELAY_CONTROL_MAX_INFLIGHT,
  type RelayControlOptions,
} from "../../src/core/relay-control.js";
import {
  RELAY_HELLO,
  RELAY_HELLO_ACK,
  encodeFrame,
} from "../../src/core/relay-protocol.js";
import { makeRoot, pathExists } from "../helpers.js";
import { runtimeCleanups, runtimeRoots } from "../setup-runtime.js";
import { encodeDecisionRequest } from "../relay-fixtures.js";

interface Deferred<T> {
  readonly promise: Promise<T>;
  resolve(value: T): void;
  reject(error: unknown): void;
}

/**
 * Creates a promise with externally accessible settle functions.
 *
 * @returns
 */
function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise: Promise<T> = new Promise<T>((res: (value: T | PromiseLike<T>) => void, rej: (reason?: unknown) => void) : void => {
    resolve = res;
    reject = rej;
  });
  return {
    promise,
    resolve,
    reject,
  };
}

interface FrameWaiter {
  resolve(frame: Buffer): void;
  reject(error: Error): void;
  timer: NodeJS.Timeout;
}

/** Test client for the relay control socket. */
class Client {
  private buffer: Buffer<ArrayBuffer> = Buffer.alloc(0);
  private readonly frames: Buffer[] = [];
  private waiters: FrameWaiter[] = [];
  private closed: boolean = false;
  private readonly closePromise: Promise<void>;
  private resolveClose!: () => void;

  /**
   * Wraps a connected socket.
   *
   * @param socket -
   */
  private constructor(readonly socket: net.Socket) {
    this.closePromise = new Promise<void>((resolve: (value: void | PromiseLike<void>) => void) : void => {
      this.resolveClose = resolve;
    });
    socket.on("data", (chunk: NonSharedBuffer) : void => this.onData(chunk));
    socket.on("close", () : void => {
      this.closed = true;
      this.resolveClose();
      const sourceWaiter: Iterable<FrameWaiter> = this.waiters.splice(0);
      for (const waiter of sourceWaiter) {
        clearTimeout(waiter.timer);
        waiter.reject(new Error("control link closed"));
      }
    });
    socket.on("error", () : void => {
      return;
    });
  }

  /**
   * Connects a client to a control socket.
   *
   * @param socketPath -
   * @returns
   */
  static async connect(socketPath: string): Promise<Client> {
    const socket: net.Socket = net.createConnection(socketPath);
    const client: Client = new Client(socket);
    await once(socket, "connect");
    return client;
  }

  /**
   * Counts buffered frames that no waiter consumed yet.
   *
   * @returns
   */
  get pendingFrames(): number {
    return this.frames.length;
  }

  /**
   * Writes raw bytes to the socket.
   *
   * @param frame -
   * @returns
   */
  send(frame: Buffer): void {
    this.socket.write(frame);
  }

  /**
   * Writes one length-prefixed frame payload.
   *
   * @param payload -
   * @returns
   */
  sendPayload(payload: Buffer): void {
    this.send(encodeFrame(payload));
  }

  /**
   * Waits for the next frame from the server.
   *
   * @param timeoutMs -
   * @returns
   */
  async next(timeoutMs: number = 1000): Promise<Buffer> {
    const frame: Buffer<ArrayBufferLike> | undefined = this.frames.shift();
    if (frame !== undefined) return frame;
    if (this.closed) throw new Error("control link closed");
    return await new Promise<Buffer>((resolve: (value: Buffer<ArrayBufferLike> | PromiseLike<Buffer<ArrayBufferLike>>) => void, reject: (reason?: unknown) => void) : void => {
      const waiter: { resolve: (value: Buffer<ArrayBufferLike> | PromiseLike<Buffer<ArrayBufferLike>>) => void; reject: (reason?: unknown) => void; timer: NodeJS.Timeout; } = {
        resolve,
        reject,
        timer: setTimeout(() : void => {
          this.waiters = this.waiters.filter((entry: FrameWaiter) : boolean => entry !== waiter);
          reject(new Error("timed out waiting for a control frame"));
        }, timeoutMs),
      };
      this.waiters.push(waiter);
    });
  }

  /**
   * Waits for the server to close the control link.
   *
   * @param timeoutMs -
   * @returns
   */
  async expectClose(timeoutMs: number = 1000): Promise<void> {
    if (this.closed) return;
    await Promise.race([
      this.closePromise,
      new Promise<never>((_: (value: PromiseLike<never>) => void, reject: (reason?: unknown) => void) : void => {
        setTimeout(() : void => reject(new Error("control link did not close")), timeoutMs).unref();
      }),
    ]);
  }

  /**
   * Destroys the underlying socket.
   *
   * @returns
   */
  destroy(): void {
    this.socket.destroy();
  }

  /**
   * Buffers incoming bytes and dispatches complete frames.
   *
   * @param chunk -
   * @returns
   */
  private onData(chunk: Buffer): void {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (this.buffer.length >= 4) {
      const length: number = this.buffer.readUInt32BE(0);
      if (this.buffer.length < length + 4) break;
      const frame: Buffer<ArrayBuffer> = this.buffer.subarray(4, length + 4);
      this.buffer = this.buffer.subarray(length + 4);
      const waiter: FrameWaiter | undefined = this.waiters.shift();
      if (waiter === undefined) {
        this.frames.push(frame);
      } else {
        clearTimeout(waiter.timer);
        waiter.resolve(frame);
      }
    }
  }
}

/**
 * Builds a client HELLO payload.
 *
 * @param runId -
 * @param pid -
 * @param version -
 * @returns
 */
function helloPayload(runId: bigint = 7n, pid: number = 4242, version: number = 1): Buffer {
  const payload: Buffer<ArrayBuffer> = Buffer.alloc(14);
  payload.writeUInt8(RELAY_HELLO, 0);
  payload.writeUInt8(version, 1);
  payload.writeBigUInt64BE(runId, 2);
  payload.writeUInt32BE(pid, 10);
  return payload;
}

/**
 * Builds an encoded decision request.
 *
 * @param id -
 * @param resource -
 * @param port -
 * @param proto -
 * @returns
 */
function request(id: bigint, resource: string, port: number = 443, proto: 1 | 2 = 1): Buffer {
  return encodeDecisionRequest({
    id,
    resource,
    port,
    proto,
  });
}

/**
 * Decodes a HELLO ACK payload.
 *
 * @param payload -
 * @returns
 */
function parseAck(payload: Buffer): { type: number; version: number; protocol: number; maxInflight: number; runId: bigint; } {
  return {
    type: payload.readUInt8(0),
    version: payload.readUInt8(1),
    protocol: payload.readUInt32BE(2),
    maxInflight: payload.readUInt32BE(6),
    runId: payload.readBigUInt64BE(10),
  };
}

/**
 * Decodes a decision payload.
 *
 * @param payload -
 * @returns
 */
function parseDecision(payload: Buffer): { type: number; id: bigint; verdict: number; reason: string; } {
  const reasonLength: number = payload.readUInt16BE(10);
  return {
    type: payload.readUInt8(0),
    id: payload.readBigUInt64BE(1),
    verdict: payload.readUInt8(9),
    reason: payload.subarray(12, 12 + reasonLength).toString("utf8"),
  };
}

/**
 * Reads and decodes the next decision frame.
 *
 * @param client -
 * @returns
 */
async function decision(client: Client): Promise<ReturnType<typeof parseDecision>> {
  return parseDecision(await client.next());
}

/**
 * Waits for a fixed number of milliseconds.
 *
 * @param ms -
 * @returns
 */
function delay(ms: number): Promise<void> {
  return new Promise((resolve: (value: void | PromiseLike<void>) => void) : NodeJS.Timeout => setTimeout(resolve, ms));
}

/**
 * Polls a predicate until it holds or the timeout expires.
 *
 * @param check -
 * @param timeoutMs -
 * @returns
 */
async function eventually(check: () => boolean, timeoutMs: number = 1000): Promise<void> {
  const deadline: number = Date.now() + timeoutMs;
  while (!check()) {
    if (Date.now() > deadline) throw new Error("condition was not reached in time");
    await delay(2);
  }
}

/**
 * Network assertion that allows every resource.
 *
 * @returns
 */
async function allowNetwork(): Promise<void> {
  return;
}

type ServerOptions = Partial<RelayControlOptions> & Pick<RelayControlOptions, "assertNetwork">;

const DEFAULT_OPTIONS: ServerOptions = { assertNetwork: allowNetwork };

/**
 * Creates a temporary base directory tracked for teardown.
 *
 * @returns
 */
async function tempRoot(): Promise<string> {
  const root: string = await makeRoot("relay-control-");
  runtimeRoots().push(root);
  return root;
}

/**
 * Starts a relay control server in a fresh temporary base directory.
 *
 * @param options -
 * @returns
 */
async function makeServer(options: ServerOptions = DEFAULT_OPTIONS): Promise<RelayControlServer> {
  const baseDir: string = await tempRoot();
  const server: RelayControlServer = new RelayControlServer({
    runId: 7n,
    assertNetwork: allowNetwork,
    baseDir,
    ...options,
  });
  runtimeCleanups().push(async () : Promise<void> => server.close());
  await server.start();
  return server;
}

/**
 * Creates an unmanaged server with the default allow-all assertion.
 *
 * @param runId -
 * @returns
 */
function manualServer(runId: bigint = 1n): RelayControlServer {
  return new RelayControlServer({ runId, assertNetwork: allowNetwork });
}

/**
 * Connects a client to a running server and tracks it for cleanup.
 *
 * @param server -
 * @returns
 */
async function connect(server: RelayControlServer): Promise<Client> {
  const client: Client = await Client.connect(server.socketPath);
  runtimeCleanups().push(() : void => client.destroy());
  return client;
}

/**
 * Sends HELLO and returns the decoded ACK.
 *
 * @param client -
 * @param runId -
 * @param pid -
 * @returns
 */
async function handshake(client: Client, runId: bigint = 7n, pid: number = 4242): Promise<ReturnType<typeof parseAck>> {
  client.sendPayload(helloPayload(runId, pid));
  return parseAck(await client.next());
}

/**
 * Starts a server, connects a client, and completes the HELLO handshake.
 *
 * @param options -
 * @returns
 */
async function session(
  options: ServerOptions = DEFAULT_OPTIONS,
): Promise<{ server: RelayControlServer; client: Client; }> {
  const server: RelayControlServer = await makeServer(options);
  const client: Client = await connect(server);
  await handshake(client);
  return {
    server,
    client,
  };
}

/**
 * Starts a session whose permission gate stays pending until released.
 *
 * @returns
 */
async function gatedSession(): Promise<{ gate: Deferred<void>; server: RelayControlServer; client: Client; }> {
  const gate: Deferred<void> = deferred();
  const { server, client } = await session({ assertNetwork: (): Promise<void> => gate.promise });
  return {
    gate,
    server,
    client,
  };
}

/**
 * Builds an assertNetwork that records resources and gates each one.
 *
 * @param gates -
 * @param seen -
 * @returns
 */
function gatedNetwork(gates: Map<string, Deferred<void>>, seen: string[] = []): (resource: string) => Promise<void> {
  return (resource: string) : Promise<void> => {
    seen.push(resource);
    const gate: Deferred<void> = deferred();
    gates.set(resource, gate);
    return gate.promise;
  };
}

/**
 * Asserts the next decision frame.
 *
 * @param client -
 * @param id -
 * @param verdict -
 * @param reason -
 * @returns
 */
async function expectDecision(client: Client, id: bigint, verdict: number, reason: string): Promise<void> {
  expect(await decision(client)).toEqual({
    type: 2,
    id,
    verdict,
    reason,
  });
}

/**
 * Sends one decision request and asserts its ruling.
 *
 * @param client -
 * @param id -
 * @param resource -
 * @param verdict -
 * @param reason -
 * @param port -
 * @param proto -
 * @returns
 */
async function ruling(
  client: Client,
  id: bigint,
  resource: string,
  verdict: number,
  reason: string,
  port: number = 443,
  proto: 1 | 2 = 1,
): Promise<void> {
  client.send(request(id, resource, port, proto));
  await expectDecision(client, id, verdict, reason);
}

/**
 * Sends one request and waits until the server holds it pending.
 *
 * @param client -
 * @param server -
 * @param id -
 * @param resource -
 * @returns
 */
async function sendPending(client: Client, server: RelayControlServer, id: bigint, resource: string): Promise<void> {
  client.send(request(id, resource));
  await eventually(() : boolean => server.pendingCount === 1);
}

/**
 * Resolves a pending gate and asserts the server drained it.
 *
 * @param gate -
 * @param server -
 * @returns
 */
async function settle(gate: Deferred<void>, server: RelayControlServer): Promise<void> {
  gate.resolve();
  await delay(5);
  expect(server.pendingCount).toBe(0);
}

/**
 * Feeds each frame to a fresh connection and expects the server to close it.
 *
 * @param frames - One buffered frame per connection.
 * @param shake - Whether to complete the HELLO handshake first.
 * @param payload - Whether the frame is an unprefixed payload.
 * @returns
 */
async function closesOn(frames: readonly Buffer[], shake: boolean, payload: boolean): Promise<void> {
  for (const frame of frames) {
    const server: RelayControlServer = await makeServer();
    const client: Client = await connect(server);
    if (shake) await handshake(client);
    if (payload) client.sendPayload(frame);
    else client.send(frame);
    await client.expectClose();
  }
}

/**
 * Returns the gate registered for a resource.
 *
 * @param gates -
 * @param resource -
 * @returns
 */
function gateFor(gates: Map<string, Deferred<void>>, resource: string): Deferred<void> {
  const gate: Deferred<void> | undefined = gates.get(resource);
  if (gate === undefined) throw new Error(`missing ${resource} gate`);
  return gate;
}

/**
 * Asserts the permission bits of a file status.
 *
 * @param stats -
 * @param mode -
 * @returns
 */
function expectMode(stats: Stats, mode: number): void {
  expect(stats.mode & 0o777).toBe(mode);
}

/**
 * Starts a server whose listen path is expected to fail.
 *
 * @param baseDir -
 * @returns
 */
async function expectStartFailure(baseDir: string): Promise<void> {
  const server: RelayControlServer = new RelayControlServer({
    runId: 1n,
    assertNetwork: allowNetwork,
    baseDir,
  });
  await expect(server.start()).rejects.toThrow(/failed to start/);
}

const CASES: Record<string, () => Promise<void>> = {
  "creates a private per-run socket directory and removes it": async () : Promise<void> => {
    const server: RelayControlServer = await makeServer();
    const socketPath: string = server.socketPath;
    const dir: string = path.dirname(socketPath);
    const dirStats: Stats = await fs.stat(dir);
    const socketStats: Stats = await fs.stat(socketPath);

    expect(dirStats.isDirectory()).toBe(true);
    expect(socketStats.isSocket()).toBe(true);
    expectMode(dirStats, 0o700);
    expectMode(socketStats, 0o600);
    expect(server.pendingCount).toBe(0);

    await server.close();
    expect(server.socketPath).toBe("");
    expect(server.pendingCount).toBe(0);
    expect(await pathExists(socketPath)).toBe(false);
    expect(await pathExists(dir)).toBe(false);
    await server.close();
  },
  "uses os.tmpdir and the default inflight limit": async () : Promise<void> => {
    const server: RelayControlServer = manualServer();
    runtimeCleanups().push(async () : Promise<void> => server.close());
    const socketPath: string = await server.start();
    expect(path.resolve(path.dirname(path.dirname(socketPath)))).toBe(path.resolve(os.tmpdir()));

    const client: Client = await connect(server);
    expect((await handshake(client, 1n)).maxInflight).toBe(RELAY_CONTROL_MAX_INFLIGHT);
  },
  "rejects a second start and allows close before start": async () : Promise<void> => {
    const server: RelayControlServer = await makeServer();
    await expect(server.start()).rejects.toMatchObject({ code: "exists" });

    const idle: RelayControlServer = manualServer();
    expect(idle.pendingCount).toBe(0);
    expect(idle.decidedCount).toBe(0);
    await idle.close();
    expect(idle.socketPath).toBe("");
  },
  "validates run ids and numeric options": async () : Promise<void> => {
    const base: { assertNetwork: () => Promise<void>; } = { assertNetwork: allowNetwork };
    for (const runId of [-1n, 1n << 64n]) {
      expect(() : RelayControlServer => new RelayControlServer({ ...base, runId })).toThrow(/unsigned 64-bit/);
    }
    for (const maxInflight of [1.5, 0, 0x1_0000_0000]) {
      expect(() : RelayControlServer => new RelayControlServer({ ...base, runId: 1n, maxInflight })).toThrow(/maxInflight/);
    }
  },
  "cleans up when the directory cannot be created": async () : Promise<void> => {
    await expectStartFailure(path.join(await tempRoot(), "missing"));
  },
  "cleans up when the socket path is unusable": async () : Promise<void> => {
    const baseDir: string = path.join(await tempRoot(), "x".repeat(120));
    await fs.mkdir(baseDir);
    await expectStartFailure(baseDir);
    expect(await fs.readdir(baseDir)).toEqual([]);
  },
  "acknowledges a matching HELLO": async () : Promise<void> => {
    const server: RelayControlServer = await makeServer({ maxInflight: 3 });
    const client: Client = await connect(server);
    expect(await handshake(
      client,
      7n,
      4242,
    ),
    ).toEqual({
      type: RELAY_HELLO_ACK,
      version: 1,
      protocol: 1,
      maxInflight: 3,
      runId: 7n,
    });
  },
  "closes a connection that never sends HELLO": async () : Promise<void> => {
    const server: RelayControlServer = await makeServer({ handshakeTimeoutMs: 20 });
    const client: Client = await connect(server);
    await client.expectClose(500);
  },
  "closes on a bad HELLO version, run id, or length": async () : Promise<void> => {
    const badHellos: Buffer[] = [
      helloPayload(
        7n,
        1,
        2,
      ),
      helloPayload(8n),
      Buffer.concat([helloPayload(), Buffer.from([0])]),
    ];
    await closesOn(badHellos, false, true);
  },
  "closes on a duplicate HELLO": async () : Promise<void> => {
    await closesOn([helloPayload()], true, true);
  },
  "rejects DECIDE_REQ before HELLO": async () : Promise<void> => {
    await closesOn([request(1n, "example.com")], false, false);
  },
  "closes on malformed frames": async () : Promise<void> => {
    const frames: Buffer<ArrayBufferLike>[] = [
      Buffer.from([
        0,
        0,
        0,
        0,
      ]),
      Buffer.from([
        0,
        0,
        0x10,
        0x01,
      ]),
      encodeFrame(Buffer.from([9])),
      encodeFrame(Buffer.from([
        1,
        0,
        0,
      ])),
    ];
    await closesOn(frames, true, false);
  },
  "allows and denies decisions using only the resource": async () : Promise<void> => {
    const seen: string[] = [];
    const { server, client } = await session({
      assertNetwork: async (resource: string) : Promise<void> => {
        seen.push(resource);
        if (resource === "blocked.test") throw new Error("blocked by policy");
        if (resource === "empty.test") throw "";
      },
    });

    // A direct IP flow and a DNS QNAME flow are separate resources; the port
    // and protocol never reach the permission decision.
    const rulings: readonly (readonly [bigint, string, number, string, number, 1 | 2])[] = [
      [1n, "example.com", 1, "allowed", 443, 1],
      [2n, "blocked.test", 0, "blocked by policy", 443, 1],
      [3n, "empty.test", 0, "permission denied", 53, 2],
      [4n, "2001:db8::1", 1, "allowed", 443, 1],
      [5n, "registry.npmjs.org", 1, "allowed", 53, 2],
    ];
    for (const [id, resource, verdict, reason, port, proto] of rulings) {
      await ruling(client, id, resource, verdict, reason, port, proto);
    }

    expect(seen).toEqual([
      "example.com",
      "blocked.test",
      "empty.test",
      "2001:db8::1",
      "registry.npmjs.org",
    ]);
    expect(server.pendingCount).toBe(0);
    expect(server.decidedCount).toBe(5);
  },
  "handles concurrent out-of-order decisions": async () : Promise<void> => {
    const gates: Map<string, Deferred<void>> = new Map<string, Deferred<void>>();
    const { server, client } = await session({ assertNetwork: gatedNetwork(gates) });

    client.send(Buffer.concat([request(10n, "a.test"), request(20n, "b.test")]));
    await eventually(() : boolean => gates.size === 2);
    expect(server.pendingCount).toBe(2);

    gateFor(gates, "b.test").resolve();
    await expectDecision(client, 20n, 1, "allowed");

    gateFor(gates, "a.test").reject(new Error("nope"));
    await expectDecision(client, 10n, 0, "nope");
    expect(server.pendingCount).toBe(0);
  },
  "bounds in-flight decisions": async () : Promise<void> => {
    const gates: Map<string, Deferred<void>> = new Map<string, Deferred<void>>();
    const seen: string[] = [];
    const { server, client } = await session({ maxInflight: 1, assertNetwork: gatedNetwork(gates, seen) });

    await sendPending(client, server, 1n, "first.test");
    client.send(request(2n, "second.test"));
    await expectDecision(client, 2n, 0, "inflight limit");
    expect(seen).toEqual(["first.test"]);

    gateFor(gates, "first.test").resolve();
    await expectDecision(client, 1n, 1, "allowed");
  },
  "denies on timeout and ignores a late permission result": async () : Promise<void> => {
    const slow: Deferred<void> = deferred();
    const { server, client } = await session({
      requestTimeoutMs: 20,
      assertNetwork: (resource: string) : Promise<void> => (resource === "slow.test" ? slow.promise : Promise.resolve()),
    });

    client.send(request(1n, "slow.test"));
    await expectDecision(client, 1n, 0, "decision timeout");

    slow.resolve();
    await delay(10);
    expect(client.pendingFrames).toBe(0);
    expect(server.pendingCount).toBe(0);

    client.send(request(2n, "fast.test"));
    await expectDecision(client, 2n, 1, "allowed");
  },
  "rejects duplicate in-flight and stale decision ids": async () : Promise<void> => {
    const { gate, server, client } = await gatedSession();
    await sendPending(client, server, 1n, "first.test");
    client.send(request(1n, "first.test"));
    await client.expectClose();
    await settle(gate, server);

    const stale: { server: RelayControlServer; client: Client; } = await session();
    stale.client.send(request(9n, "once.test"));
    await expectDecision(stale.client, 9n, 1, "allowed");
    stale.client.send(request(9n, "once.test"));
    await stale.client.expectClose();
  },
  "denies pending decisions when the control link is lost": async () : Promise<void> => {
    const { gate, server, client } = await gatedSession();
    await sendPending(client, server, 1n, "pending.test");

    client.destroy();
    await client.expectClose();
    await eventually(() : boolean => server.pendingCount === 0);
    await settle(gate, server);
  },
  "accepts only one control connection for the run": async () : Promise<void> => {
    const { server, client: first } = await session();
    const second: Client = await connect(server);
    await second.expectClose();

    first.send(request(1n, "still.test"));
    await expectDecision(first, 1n, 1, "allowed");

    first.destroy();
    await first.expectClose();
    await delay(5);

    const late: Client = await connect(server);
    await late.expectClose();
  },
  "closes cleanly with a pending decision": async () : Promise<void> => {
    const { gate, server, client } = await gatedSession();
    await sendPending(client, server, 1n, "pending.test");
    const socketPath: string = server.socketPath;

    await server.close();
    await client.expectClose();
    await settle(gate, server);
    expect(await pathExists(socketPath)).toBe(false);
    await server.close();
  },
  "handles frames split across socket chunks": async () : Promise<void> => {
    const { client } = await session();
    const frame: Buffer<ArrayBufferLike> = request(9n, "partial.test");
    const chunks: Buffer<ArrayBufferLike>[] = [
      frame.subarray(0, 1),
      frame.subarray(1, 4),
      frame.subarray(4, -1),
      frame.subarray(-1),
    ];

    for (const chunk of chunks.slice(0, -1)) {
      client.send(chunk);
      await delay(5);
    }
    client.send(chunks.at(-1) ?? frame);

    await expectDecision(client, 9n, 1, "allowed");
  },
};

describe("RelayControlServer", () : void => {
  for (const [name, run] of Object.entries(CASES)) {
    it(name, run);
  }
});
