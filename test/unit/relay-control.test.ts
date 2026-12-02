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
 * @returns The promise together with its settle handles.
 */
function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise: Promise<T> = new Promise<T>((res, rej): void => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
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
   * @param socket - Connected client socket.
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
   * @param socketPath - Unix socket the server listens on.
   * @returns The connected client.
   */
  static async connect(socketPath: string): Promise<Client> {
    const socket: net.Socket = net.createConnection(socketPath);
    const client: Client = new Client(socket);
    await once(socket, "connect");
    return client;
  }

  /**
   * Dials a running server and registers the client for teardown.
   *
   * @param server - Server to dial.
   * @returns The connected, cleanup-tracked client.
   */
  static async dial(server: RelayControlServer): Promise<Client> {
    const client: Client = await Client.connect(server.socketPath);
    runtimeCleanups().push(client.destroy.bind(client));
    return client;
  }

  /**
   * Counts buffered frames that no waiter consumed yet.
   *
   * @returns Number of unread frames.
   */
  get pendingFrames(): number {
    return this.frames.length;
  }

  /**
   * Writes raw bytes to the socket.
   *
   * @param frame - Bytes to write.
   */
  send(frame: Buffer): void {
    this.socket.write(frame);
  }

  /**
   * Writes one length-prefixed frame payload.
   *
   * @param payload - Frame body without its length prefix.
   */
  sendPayload(payload: Buffer): void {
    this.send(encodeFrame(payload));
  }

  /**
   * Waits for the next frame from the server.
   *
   * @param timeoutMs - How long to wait before failing.
   * @returns The next control frame.
   */
  async next(timeoutMs: number = 1000): Promise<Buffer> {
    const buffered: Buffer | undefined = this.frames.shift();
    if (buffered !== undefined) return buffered;
    if (this.closed) throw new Error("control link closed");
    return await this.waitFrame(timeoutMs);
  }

  /**
   * Queues a one-shot frame waiter that fails after the timeout.
   *
   * @param timeoutMs - How long the waiter stays armed.
   * @returns The frame delivered to the waiter.
   */
  private waitFrame(timeoutMs: number): Promise<Buffer> {
    const pending: Deferred<Buffer> = deferred<Buffer>();
    const waiter: FrameWaiter = {
      resolve: pending.resolve,
      reject: pending.reject,
      timer: setTimeout(() : void => {
        this.waiters = this.waiters.filter((entry: FrameWaiter) : boolean => entry !== waiter);
        pending.reject(new Error("timed out waiting for a control frame"));
      }, timeoutMs),
    };
    this.waiters.push(waiter);
    return pending.promise;
  }

  /**
   * Waits for the server to close the control link.
   *
   * @param timeoutMs - How long to wait for the close.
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
   */
  destroy(): void {
    this.socket.destroy();
  }

  /**
   * Buffers incoming bytes and dispatches complete frames.
   *
   * @param chunk - Bytes read from the socket.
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
 * @param runId - Run identifier the client claims.
 * @param pid - Client process id.
 * @param version - Wire version byte.
 * @returns The unencoded HELLO payload.
 */
function helloPayload(runId: bigint = 7n, pid: number = 4242, version: number = 1): Buffer {
  const payload: Buffer<ArrayBuffer> = Buffer.alloc(14);
  payload[0] = RELAY_HELLO;
  payload[1] = version;
  payload.writeBigUInt64BE(runId, 2);
  payload.writeUInt32BE(pid, 10);
  return payload;
}

/**
 * Builds an encoded decision request.
 *
 * @param id - Decision id.
 * @param resource - Permission resource name.
 * @param port - Destination port.
 * @param proto - Transport protocol selector.
 * @returns The length-prefixed request frame.
 */
function request(id: bigint, resource: string, port: number = 443, proto: 1 | 2 = 1): Buffer {
  return encodeDecisionRequest({ id, resource, port, proto });
}

/**
 * Decodes a HELLO ACK payload.
 *
 * @param payload - Frame body without its length prefix.
 * @returns The decoded acknowledgement fields.
 */
function parseAck(payload: Buffer): { type: number; version: number; protocol: number; maxInflight: number; runId: bigint; } {
  const type: number = payload.readUInt8(0);
  const version: number = payload.readUInt8(1);
  const protocol: number = payload.readUInt32BE(2);
  const maxInflight: number = payload.readUInt32BE(6);
  const runId: bigint = payload.readBigUInt64BE(10);
  return { type, version, protocol, maxInflight, runId };
}

/**
 * Decodes a decision payload.
 *
 * @param payload - Frame body without its length prefix.
 * @returns The decoded verdict fields.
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
 * @param client - Client the frame is read from.
 * @returns The decoded verdict fields.
 */
async function decision(client: Client): Promise<ReturnType<typeof parseDecision>> {
  return parseDecision(await client.next());
}

/**
 * Waits for a fixed number of milliseconds.
 *
 * @param ms - Delay in milliseconds.
 * @returns A promise settled after the delay.
 */
function delay(ms: number): Promise<void> {
  return new Promise((resolve: (value: void | PromiseLike<void>) => void) : NodeJS.Timeout => setTimeout(resolve, ms));
}

/**
 * Polls a predicate until it holds or the timeout expires.
 *
 * @param check - Predicate that must become true.
 * @param timeoutMs - Longest time to keep polling.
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
 */
async function allowNetwork(): Promise<void> {
  return;
}

type ServerOptions = Partial<RelayControlOptions> & Pick<RelayControlOptions, "assertNetwork">;

const DEFAULT_OPTIONS: ServerOptions = { assertNetwork: allowNetwork };

/**
 * Creates a temporary base directory tracked for teardown.
 *
 * @returns The fresh directory path.
 */
async function tempRoot(): Promise<string> {
  const root: string = await makeRoot("relay-control-");
  runtimeRoots().push(root);
  return root;
}

/**
 * Starts a relay control server in a fresh temporary base directory.
 *
 * @param options - Server overrides on top of the defaults.
 * @returns The started server.
 */
async function makeServer(options: ServerOptions = DEFAULT_OPTIONS): Promise<RelayControlServer> {
  const baseDir: string = await tempRoot();
  const config: RelayControlOptions = { runId: 7n, assertNetwork: allowNetwork, baseDir, ...options };
  const server: RelayControlServer = new RelayControlServer(config);
  runtimeCleanups().push(async () : Promise<void> => server.close());
  await server.start();
  return server;
}

/**
 * Creates an unmanaged server with the default allow-all assertion.
 *
 * @param runId - Run identifier to advertise.
 * @returns An unstarted server.
 */
function manualServer(runId: bigint = 1n): RelayControlServer {
  const config: RelayControlOptions = { runId, assertNetwork: allowNetwork };
  return new RelayControlServer(config);
}

/**
 * Sends HELLO and returns the decoded ACK.
 *
 * @param client - Client that performs the handshake.
 * @param runId - Run identifier the client claims.
 * @param pid - Client process id.
 * @returns The decoded acknowledgement fields.
 */
async function handshake(client: Client, runId: bigint = 7n, pid: number = 4242): Promise<ReturnType<typeof parseAck>> {
  client.sendPayload(helloPayload(runId, pid));
  return parseAck(await client.next());
}

/**
 * Starts a server, connects a client, and completes the HELLO handshake.
 *
 * @param options - Server overrides on top of the defaults.
 * @returns The running server and its handshaken client.
 */
async function session(
  options: ServerOptions = DEFAULT_OPTIONS,
): Promise<{ server: RelayControlServer; client: Client; }> {
  const server: RelayControlServer = await makeServer(options);
  const client: Client = await Client.dial(server);
  await handshake(client);
  return { server, client };
}

/**
 * Starts a session whose permission gate stays pending until released.
 *
 * @returns The pending gate, server, and handshaken client.
 */
async function gatedSession(): Promise<{ gate: Deferred<void>; server: RelayControlServer; client: Client; }> {
  const gate: Deferred<void> = deferred();
  const opts: ServerOptions = { assertNetwork: (): Promise<void> => gate.promise };
  const { server, client } = await session(opts);
  return { gate, server, client };
}

type NetworkAssert = (resource: string) => Promise<void>;

/**
 * Builds an assertNetwork that records resources and gates each one.
 *
 * @param gates - Map the gates are published into.
 * @param seen - Record of resources in assertion order.
 * @returns An assertion that blocks until its resource gate settles.
 */
function gatedNetwork(gates: Map<string, Deferred<void>>, seen: string[] = []): NetworkAssert {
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
 * @param client - Client the frame is read from.
 * @param id - Expected decision id.
 * @param verdict - Expected verdict byte.
 * @param reason - Expected reason text.
 */
async function expectDecision(client: Client, id: bigint, verdict: number, reason: string): Promise<void> {
  expect(await decision(client)).toEqual({ type: 2, id, verdict, reason });
}

/**
 * Sends one request and waits until the server holds it pending.
 *
 * @param client - Client that sends the request.
 * @param server - Server expected to hold the decision.
 * @param id - Decision id.
 * @param resource - Permission resource name.
 */
async function sendPending(client: Client, server: RelayControlServer, id: bigint, resource: string): Promise<void> {
  client.send(request(id, resource));
  await eventually(() : boolean => server.pendingCount === 1);
}

/**
 * Resolves a pending gate and asserts the server drained it.
 *
 * @param gate - Gate to release.
 * @param server - Server expected to drain the decision.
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
 */
async function closesOn(frames: readonly Buffer[], shake: boolean, payload: boolean): Promise<void> {
  for (const frame of frames) {
    const server: RelayControlServer = await makeServer();
    const client: Client = await Client.dial(server);
    if (shake) await handshake(client);
    if (payload) client.sendPayload(frame);
    else client.send(frame);
    await client.expectClose();
  }
}

/**
 * Returns the gate registered for a resource.
 *
 * @param gates - Map the gates were published into.
 * @param resource - Resource whose gate is wanted.
 * @returns The registered gate.
 */
function gateFor(gates: Map<string, Deferred<void>>, resource: string): Deferred<void> {
  const gate: Deferred<void> | undefined = gates.get(resource);
  if (gate === undefined) throw new Error(`missing ${resource} gate`);
  return gate;
}

/**
 * Asserts the permission bits of a file status.
 *
 * @param stats - Status to inspect.
 * @param mode - Expected permission bits.
 */
function expectMode(stats: Stats, mode: number): void {
  expect(stats.mode & 0o777).toBe(mode);
}

/**
 * Starts a server whose listen path is expected to fail.
 *
 * @param baseDir - Base directory handed to the server.
 */
async function expectStartFailure(baseDir: string): Promise<void> {
  const config: RelayControlOptions = { runId: 1n, assertNetwork: allowNetwork, baseDir };
  await expect(new RelayControlServer(config).start()).rejects.toThrow(/failed to start/);
}

const CASES: readonly (readonly [string, () => Promise<void>])[] = [
  ["creates a private per-run socket directory and removes it", async () : Promise<void> => {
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
    expect(await Promise.all([pathExists(socketPath), pathExists(dir)])).toEqual([false, false]);
    await server.close();
  }],
  ["uses os.tmpdir and the default inflight limit", async function usesTmpdir() : Promise<void> {
    const server: RelayControlServer = manualServer();
    const socketPath: string = await server.start();
    runtimeCleanups().push((): Promise<void> => server.close());
    expect(path.resolve(path.dirname(path.dirname(socketPath)))).toBe(path.resolve(os.tmpdir()));

    const ack: ReturnType<typeof parseAck> = await handshake(await Client.dial(server), 1n);
    expect(ack.maxInflight).toBe(RELAY_CONTROL_MAX_INFLIGHT);
  }],
  ["rejects a second start and allows close before start", async () : Promise<void> => {
    const server: RelayControlServer = await makeServer();
    await expect(server.start()).rejects.toMatchObject({ code: "exists" });

    const idle: RelayControlServer = manualServer();
    const before: readonly number[] = [idle.pendingCount, idle.decidedCount];
    await idle.close();
    expect({ before, socketPath: idle.socketPath }).toEqual({ before: [0, 0], socketPath: "" });
  }],
  ["validates run ids and numeric options", async function validatesNumbers() : Promise<void> {
    const base: { assertNetwork: () => Promise<void>; } = { assertNetwork: allowNetwork };
    for (const runId of [-1n, 1n << 64n]) {
      expect(() : RelayControlServer => new RelayControlServer({ ...base, runId })).toThrow(/unsigned 64-bit/);
    }
    for (const maxInflight of [1.5, 0, 0x1_0000_0000]) {
      expect(() : RelayControlServer => new RelayControlServer({ ...base, runId: 1n, maxInflight })).toThrow(/maxInflight/);
    }
  }],
  ["cleans up when the directory cannot be created", async () : Promise<void> => {
    await expectStartFailure(path.join(await tempRoot(), "missing"));
  }],
  ["cleans up when the socket path is unusable", async function unusableSocketPath() : Promise<void> {
    const baseDir: string = path.join(await tempRoot(), "x".repeat(120));
    await fs.mkdir(baseDir);
    await expectStartFailure(baseDir);
    expect(await fs.readdir(baseDir)).toEqual([]);
  }],
  ["acknowledges a matching HELLO", async () : Promise<void> => {
    const server: RelayControlServer = await makeServer({ maxInflight: 3 });
    const ack: ReturnType<typeof parseAck> = await handshake(await Client.dial(server), 7n, 4242);
    expect(ack).toEqual({ type: RELAY_HELLO_ACK, version: 1, protocol: 1, maxInflight: 3, runId: 7n });
  }],
  ["closes a connection that never sends HELLO", async function neverSendsHello() : Promise<void> {
    const server: RelayControlServer = await makeServer({ handshakeTimeoutMs: 20 });
    await (await Client.dial(server)).expectClose(500);
  }],
  ["closes on a bad HELLO version, run id, or length", async () : Promise<void> => {
    const badHellos: Buffer[] = [helloPayload(7n, 1, 2), helloPayload(8n), Buffer.concat([helloPayload(), Buffer.from([0])])];
    await closesOn(badHellos, false, true);
  }],
  ["closes on a duplicate HELLO", async function duplicateHello() : Promise<void> {
    await closesOn([helloPayload()], true, true);
  }],
  ["rejects DECIDE_REQ before HELLO", async () : Promise<void> => {
    await closesOn([request(1n, "example.com")], false, false);
  }],
  ["closes on malformed frames", async function malformedFrames() : Promise<void> {
    const frames: Buffer[] = [
      Buffer.from([0, 0, 0, 0]),
      Buffer.from([0, 0, 0x10, 0x01]),
      encodeFrame(Buffer.from([9])),
      encodeFrame(Buffer.from([1, 0, 0])),
    ];
    await closesOn(frames, true, false);
  }],
  ["allows and denies decisions using only the resource", async () : Promise<void> => {
    const seen: string[] = [];
    const opened: { server: RelayControlServer; client: Client; } = await session({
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
      opened.client.send(request(id, resource, port, proto));
      await expectDecision(opened.client, id, verdict, reason);
    }

    expect(seen).toEqual([
      "example.com",
      "blocked.test",
      "empty.test",
      "2001:db8::1",
      "registry.npmjs.org",
    ]);
    expect(opened.server.pendingCount).toStrictEqual(0);
    expect(opened.server.decidedCount).toBe(5);
  }],
  ["handles concurrent out-of-order decisions", async function outOfOrder() : Promise<void> {
    const gates: Map<string, Deferred<void>> = new Map<string, Deferred<void>>();
    const { server, client } = await session({ assertNetwork: gatedNetwork(gates) });

    client.send(Buffer.concat([request(10n, "a.test"), request(20n, "b.test")]));
    await eventually(() : boolean => gates.size === 2);
    expect(server.pendingCount).toStrictEqual(2);

    gateFor(gates, "b.test").resolve();
    await expectDecision(client, 20n, 1, "allowed");

    gateFor(gates, "a.test").reject(new Error("nope"));
    await expectDecision(client, 10n, 0, "nope");
    expect(server.pendingCount).toBe(0);
  }],
  ["bounds in-flight decisions", async () : Promise<void> => {
    const gates: Map<string, Deferred<void>> = new Map<string, Deferred<void>>();
    const seen: string[] = [];
    const { server, client } = await session({ maxInflight: 1, assertNetwork: gatedNetwork(gates, seen) });

    await sendPending(client, server, 1n, "first.test");
    client.send(request(2n, "second.test"));
    await expectDecision(client, 2n, 0, "inflight limit");
    expect(seen).toEqual(["first.test"]);

    const firstGate: Deferred<void> = gateFor(gates, "first.test");
    firstGate.resolve();
    await expectDecision(client, 1n, 1, "allowed");
  }],
  ["denies on timeout and ignores a late permission result", async function latePermission() : Promise<void> {
    const slow: Deferred<void> = deferred();
    const { server, client } = await session({
      requestTimeoutMs: 20,
      assertNetwork: (resource: string) : Promise<void> => (resource === "slow.test" ? slow.promise : Promise.resolve()),
    });

    client.send(request(1n, "slow.test"));
    await expectDecision(client, 1n, 0, "decision timeout");

    slow.resolve();
    await delay(10);
    expect(client.pendingFrames).toStrictEqual(0);
    expect(server.pendingCount).toBe(0);

    client.send(request(2n, "fast.test"));
    await expectDecision(client, 2n, 1, "allowed");
  }],
  ["rejects duplicate in-flight and stale decision ids", async () : Promise<void> => {
    const { gate, server, client } = await gatedSession();
    await sendPending(client, server, 1n, "first.test");
    const duplicate: Buffer = request(1n, "first.test");
    client.send(duplicate);
    await client.expectClose();
    await settle(gate, server);

    const stale: { server: RelayControlServer; client: Client; } = await session();
    stale.client.send(request(9n, "once.test"));
    await expectDecision(stale.client, 9n, 1, "allowed");
    stale.client.send(request(9n, "once.test"));
    await stale.client.expectClose();
  }],
  ["denies pending decisions when the control link is lost", async function lostLink() : Promise<void> {
    const run: { gate: Deferred<void>; server: RelayControlServer; client: Client; } = await gatedSession();
    await sendPending(run.client, run.server, 1n, "pending.test");

    run.client.destroy();
    await run.client.expectClose();
    await eventually(() : boolean => run.server.pendingCount === 0);
    await settle(run.gate, run.server);
  }],
  ["accepts only one control connection for the run", async () : Promise<void> => {
    const { server, client: first } = await session();
    const second: Client = await Client.dial(server);
    await second.expectClose();

    first.send(request(1n, "still.test"));
    await expectDecision(first, 1n, 1, "allowed");

    first.destroy();
    await first.expectClose();
    await delay(5);

    await (await Client.dial(server)).expectClose();
  }],
  ["closes cleanly with a pending decision", async function closesCleanly() : Promise<void> {
    const { gate, server, client } = await gatedSession();
    const socketPath: string = server.socketPath;
    await sendPending(client, server, 1n, "pending.test");

    await server.close();
    await client.expectClose();
    await settle(gate, server);
    expect(await pathExists(socketPath)).toBe(false);
    await server.close();
  }],
  ["handles frames split across socket chunks", async () : Promise<void> => {
    const { client } = await session();
    const frame: Buffer = request(9n, "partial.test");
    const chunks: Buffer[] = [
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
  }],
];

/**
 * Registers every relay control case with the enclosing suite.
 */
function registerCases(): void {
  for (const entry of CASES) it(...entry);
}

describe("RelayControlServer", registerCases);
