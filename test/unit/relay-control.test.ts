import { afterEach, describe, expect, it } from "vitest";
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
  encodeDecisionRequest,
  encodeFrame,
} from "../../src/core/relay-protocol.js";
import { makeRoot, pathExists } from "../helpers.js";

interface Deferred<T> {
  readonly promise: Promise<T>;
  resolve(value: T): void;
  reject(error: unknown): void;
}

/**
 * Creates a promise with externally accessible settle functions.
 *
 * @returns {Deferred<T>}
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
   * @param {net.Socket} socket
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
   * @param {string} socketPath
   * @returns {Promise<Client>}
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
   * @returns {number}
   */
  get pendingFrames(): number {
    return this.frames.length;
  }

  /**
   * Writes raw bytes to the socket.
   *
   * @param {Buffer} frame
   * @returns {void}
   */
  send(frame: Buffer): void {
    this.socket.write(frame);
  }

  /**
   * Writes one length-prefixed frame payload.
   *
   * @param {Buffer} payload
   * @returns {void}
   */
  sendPayload(payload: Buffer): void {
    this.send(encodeFrame(payload));
  }

  /**
   * Waits for the next frame from the server.
   *
   * @param {number} [timeoutMs]
   * @returns {Promise<Buffer>}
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
   * @param {number} [timeoutMs]
   * @returns {Promise<void>}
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
   * @returns {void}
   */
  destroy(): void {
    this.socket.destroy();
  }

  /**
   * Buffers incoming bytes and dispatches complete frames.
   *
   * @param {Buffer} chunk
   * @returns {void}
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
 * @param {bigint} [runId]
 * @param {number} [pid]
 * @param {number} [version]
 * @returns {Buffer}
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
 * @param {bigint} id
 * @param {string} resource
 * @param {number} [port]
 * @param {1 | 2} [proto]
 * @returns {Buffer}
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
 * @param {Buffer} payload
 * @returns {{ type: number; version: number; protocol: number; maxInflight: number; runId: bigint; }}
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
 * @param {Buffer} payload
 * @returns {{ type: number; id: bigint; verdict: number; reason: string; }}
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
 * @param {Client} client
 * @returns {Promise<ReturnType<typeof parseDecision>>}
 */
async function decision(client: Client): Promise<ReturnType<typeof parseDecision>> {
  return parseDecision(await client.next());
}

/**
 * Waits for a fixed number of milliseconds.
 *
 * @param {number} ms
 * @returns {Promise<void>}
 */
function delay(ms: number): Promise<void> {
  return new Promise((resolve: (value: void | PromiseLike<void>) => void) : NodeJS.Timeout => setTimeout(resolve, ms));
}

/**
 * Polls a predicate until it holds or the timeout expires.
 *
 * @param {() => boolean} check
 * @param {number} [timeoutMs]
 * @returns {Promise<void>}
 */
async function eventually(check: () => boolean, timeoutMs: number = 1000): Promise<void> {
  const deadline: number = Date.now() + timeoutMs;
  while (!check()) {
    if (Date.now() > deadline) throw new Error("condition was not reached in time");
    await delay(2);
  }
}

const servers: RelayControlServer[] = [];
const clients: Client[] = [];
const roots: string[] = [];

afterEach(async () : Promise<void> => {
  const sourceClient: Iterable<Client> = clients.splice(0);
  for (const client of sourceClient) client.destroy();
  await Promise.all(servers.splice(0).map(async (server: RelayControlServer) : Promise<void> => server.close()));
  const sourceRoot: Iterable<string> = roots.splice(0);
  for (const root of sourceRoot) await fs.rm(root, { recursive: true, force: true });
});

/**
 * Starts a relay control server in a fresh temporary base directory.
 *
 * @param {Partial<RelayControlOptions> & Pick<RelayControlOptions, "assertNetwork">} [options]
 * @returns {Promise<RelayControlServer>}
 */
async function makeServer(
  options: Partial<RelayControlOptions> & Pick<RelayControlOptions, "assertNetwork"> = { assertNetwork: async () : Promise<void> => { return; } },
): Promise<RelayControlServer> {
  const baseDir: string = await makeRoot("relay-control-");
  roots.push(baseDir);
  const server: RelayControlServer = new RelayControlServer({
    runId: 7n,
    assertNetwork: async () : Promise<void> => { return; },
    baseDir,
    ...options,
  });
  servers.push(server);
  await server.start();
  return server;
}

/**
 * Connects a client to a running server and tracks it for cleanup.
 *
 * @param {RelayControlServer} server
 * @returns {Promise<Client>}
 */
async function connect(server: RelayControlServer): Promise<Client> {
  const client: Client = await Client.connect(server.socketPath);
  clients.push(client);
  return client;
}

/**
 * Sends HELLO and returns the decoded ACK.
 *
 * @param {Client} client
 * @param {bigint} [runId]
 * @param {number} [pid]
 * @returns {Promise<ReturnType<typeof parseAck>>}
 */
async function handshake(client: Client, runId: bigint = 7n, pid: number = 4242): Promise<ReturnType<typeof parseAck>> {
  client.sendPayload(helloPayload(runId, pid));
  return parseAck(await client.next());
}

describe("RelayControlServer", () : void => {
  it("creates a private per-run socket directory and removes it", async () : Promise<void> => {
    const server: RelayControlServer = await makeServer();
    const socketPath: string = server.socketPath;
    const dir: string = path.dirname(socketPath);
    const dirStats: Stats = await fs.stat(dir);
    const socketStats: Stats = await fs.stat(socketPath);

    expect(dirStats.isDirectory()).toBe(true);
    expect(dirStats.mode & 0o777).toBe(0o700);
    expect(socketStats.isSocket()).toBe(true);
    expect(socketStats.mode & 0o777).toBe(0o600);
    expect(server.pendingCount).toBe(0);

    await server.close();
    expect(server.socketPath).toBe("");
    expect(await pathExists(socketPath)).toBe(false);
    expect(await pathExists(dir)).toBe(false);
    expect(server.pendingCount).toBe(0);
    await server.close();
  });

  it("uses os.tmpdir and the default inflight limit", async () : Promise<void> => {
    const server: RelayControlServer = new RelayControlServer({ runId: 1n, assertNetwork: async () : Promise<void> => { return; } });
    servers.push(server);
    const socketPath: string = await server.start();
    expect(path.resolve(path.dirname(path.dirname(socketPath)))).toBe(path.resolve(os.tmpdir()));

    const client: Client = await connect(server);
    expect((await handshake(client, 1n)).maxInflight).toBe(RELAY_CONTROL_MAX_INFLIGHT);
  });

  it("rejects a second start and allows close before start", async () : Promise<void> => {
    const server: RelayControlServer = await makeServer();
    await expect(server.start()).rejects.toMatchObject({ code: "exists" });

    const idle: RelayControlServer = new RelayControlServer({ runId: 1n, assertNetwork: async () : Promise<void> => { return; } });
    expect(idle.pendingCount).toBe(0);
    expect(idle.decidedCount).toBe(0);
    await idle.close();
    expect(idle.socketPath).toBe("");
  });

  it("validates run ids and numeric options", () : void => {
    const base: { assertNetwork: () => Promise<void>; } = { assertNetwork: async () : Promise<void> => { return; } };
    expect(() : RelayControlServer => new RelayControlServer({ ...base, runId: -1n })).toThrow(/unsigned 64-bit/);
    expect(() : RelayControlServer => new RelayControlServer({ ...base, runId: 1n << 64n })).toThrow(/unsigned 64-bit/);
    expect(() : RelayControlServer => new RelayControlServer({
      ...base,
      runId: 1n,
      maxInflight: 1.5,
    })).toThrow(/maxInflight/);
    expect(() : RelayControlServer => new RelayControlServer({
      ...base,
      runId: 1n,
      maxInflight: 0,
    })).toThrow(/maxInflight/);
    expect(() : RelayControlServer => new RelayControlServer({
      ...base,
      runId: 1n,
      maxInflight: 0x1_0000_0000,
    })).toThrow(/maxInflight/);
  });

  it("cleans up when the directory cannot be created", async () : Promise<void> => {
    const root: string = await makeRoot("relay-control-");
    roots.push(root);
    const server: RelayControlServer = new RelayControlServer({
      runId: 1n,
      assertNetwork: async () : Promise<void> => { return; },
      baseDir: path.join(root, "missing"),
    });
    await expect(server.start()).rejects.toThrow(/failed to start/);
  });

  it("cleans up when the socket path is unusable", async () : Promise<void> => {
    const root: string = await makeRoot("relay-control-");
    roots.push(root);
    const baseDir: string = path.join(root, "x".repeat(120));
    await fs.mkdir(baseDir);
    const server: RelayControlServer = new RelayControlServer({
      runId: 1n,
      assertNetwork: async () : Promise<void> => { return; },
      baseDir,
    });
    await expect(server.start()).rejects.toThrow(/failed to start/);
    expect(await fs.readdir(baseDir)).toEqual([]);
  });

  it("acknowledges a matching HELLO", async () : Promise<void> => {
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
  });

  it("closes a connection that never sends HELLO", async () : Promise<void> => {
    const server: RelayControlServer = await makeServer({ handshakeTimeoutMs: 20 });
    const client: Client = await connect(server);
    await client.expectClose(500);
  });

  it("closes on a bad HELLO version, run id, or length", async () : Promise<void> => {
    const cases: Buffer[] = [
      helloPayload(
        7n,
        1,
        2,
      ),
      helloPayload(8n),
      Buffer.concat([helloPayload(), Buffer.from([0])]),
    ];
    for (const payload of cases) {
      const server: RelayControlServer = await makeServer();
      const client: Client = await connect(server);
      client.sendPayload(payload);
      await client.expectClose();
    }
  });

  it("closes on a duplicate HELLO", async () : Promise<void> => {
    const server: RelayControlServer = await makeServer();
    const client: Client = await connect(server);
    await handshake(client);
    client.sendPayload(helloPayload());
    await client.expectClose();
  });

  it("rejects DECIDE_REQ before HELLO", async () : Promise<void> => {
    const server: RelayControlServer = await makeServer();
    const client: Client = await connect(server);
    client.send(request(1n, "example.com"));
    await client.expectClose();
  });

  it("closes on malformed frames", async () : Promise<void> => {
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
    for (const frame of frames) {
      const server: RelayControlServer = await makeServer();
      const client: Client = await connect(server);
      await handshake(client);
      client.send(frame);
      await client.expectClose();
    }
  });

  it("allows and denies decisions using only the resource", async () : Promise<void> => {
    const seen: string[] = [];
    const server: RelayControlServer = await makeServer({
      assertNetwork: async (resource: string) : Promise<void> => {
        seen.push(resource);
        if (resource === "blocked.test") throw new Error("blocked by policy");
        if (resource === "empty.test") throw "";
      },
    });
    const client: Client = await connect(server);
    await handshake(client);

    client.send(request(
      1n,
      "example.com",
      443,
      1,
    ),
    );
    expect(await decision(client)).toEqual({
      type: 2,
      id: 1n,
      verdict: 1,
      reason: "allowed",
    });

    client.send(request(
      2n,
      "blocked.test",
      443,
      1,
    ),
    );
    expect(await decision(client)).toEqual({
      type: 2,
      id: 2n,
      verdict: 0,
      reason: "blocked by policy",
    });

    client.send(request(
      3n,
      "empty.test",
      53,
      2,
    ),
    );
    expect(await decision(client)).toEqual({
      type: 2,
      id: 3n,
      verdict: 0,
      reason: "permission denied",
    });

    // A direct IP flow and a DNS QNAME flow are separate resources; the port
    // and protocol never reach the permission decision.
    client.send(request(
      4n,
      "2001:db8::1",
      443,
      1,
    ),
    );
    expect(await decision(client)).toEqual({
      type: 2,
      id: 4n,
      verdict: 1,
      reason: "allowed",
    });
    client.send(request(
      5n,
      "registry.npmjs.org",
      53,
      2,
    ),
    );
    expect(await decision(client)).toEqual({
      type: 2,
      id: 5n,
      verdict: 1,
      reason: "allowed",
    });

    expect(seen).toEqual([
      "example.com",
      "blocked.test",
      "empty.test",
      "2001:db8::1",
      "registry.npmjs.org",
    ]);
    expect(server.pendingCount).toBe(0);
    expect(server.decidedCount).toBe(5);
  });

  it("handles concurrent out-of-order decisions", async () : Promise<void> => {
    const gates: Map<string, Deferred<void>> = new Map<string, Deferred<void>>();
    const server: RelayControlServer = await makeServer({
      assertNetwork: (resource: string) : Promise<void> => {
        const gate: Deferred<void> = deferred();
        gates.set(resource, gate);
        return gate.promise;
      },
    });
    const client: Client = await connect(server);
    await handshake(client);

    client.send(Buffer.concat([request(10n, "a.test"), request(20n, "b.test")]));
    await eventually(() : boolean => gates.size === 2);
    expect(server.pendingCount).toBe(2);

    const secondGate: Deferred<void> | undefined = gates.get("b.test");
    if (secondGate === undefined) throw new Error("missing b.test gate");
    secondGate.resolve();
    expect(await decision(client)).toEqual({
      type: 2,
      id: 20n,
      verdict: 1,
      reason: "allowed",
    });

    const firstGate: Deferred<void> | undefined = gates.get("a.test");
    if (firstGate === undefined) throw new Error("missing a.test gate");
    firstGate.reject(new Error("nope"));
    expect(await decision(client)).toEqual({
      type: 2,
      id: 10n,
      verdict: 0,
      reason: "nope",
    });
    expect(server.pendingCount).toBe(0);
  });

  it("bounds in-flight decisions", async () : Promise<void> => {
    const gate: Deferred<void> = deferred();
    const seen: string[] = [];
    const server: RelayControlServer = await makeServer({
      maxInflight: 1,
      assertNetwork: (resource: string) : Promise<void> => {
        seen.push(resource);
        return gate.promise;
      },
    });
    const client: Client = await connect(server);
    await handshake(client);

    client.send(request(1n, "first.test"));
    await eventually(() : boolean => server.pendingCount === 1);
    client.send(request(2n, "second.test"));
    expect(await decision(client)).toEqual({
      type: 2,
      id: 2n,
      verdict: 0,
      reason: "inflight limit",
    });
    expect(seen).toEqual(["first.test"]);

    gate.resolve();
    expect(await decision(client)).toEqual({
      type: 2,
      id: 1n,
      verdict: 1,
      reason: "allowed",
    });
  });

  it("denies on timeout and ignores a late permission result", async () : Promise<void> => {
    const slow: Deferred<void> = deferred();
    const server: RelayControlServer = await makeServer({
      requestTimeoutMs: 20,
      assertNetwork: (resource: string) : Promise<void> => (resource === "slow.test" ? slow.promise : Promise.resolve()),
    });
    const client: Client = await connect(server);
    await handshake(client);

    client.send(request(1n, "slow.test"));
    expect(await decision(client)).toEqual({
      type: 2,
      id: 1n,
      verdict: 0,
      reason: "decision timeout",
    });

    slow.resolve();
    await delay(10);
    expect(client.pendingFrames).toBe(0);
    expect(server.pendingCount).toBe(0);

    client.send(request(2n, "fast.test"));
    expect(await decision(client)).toEqual({
      type: 2,
      id: 2n,
      verdict: 1,
      reason: "allowed",
    });
  });

  it("rejects duplicate in-flight and stale decision ids", async () : Promise<void> => {
    const gate: Deferred<void> = deferred();
    const server: RelayControlServer = await makeServer({ assertNetwork: () : Promise<void> => gate.promise });
    const client: Client = await connect(server);
    await handshake(client);
    client.send(request(1n, "first.test"));
    await eventually(() : boolean => server.pendingCount === 1);
    client.send(request(1n, "first.test"));
    await client.expectClose();
    gate.resolve();
    await delay(5);
    expect(server.pendingCount).toBe(0);

    const staleServer: RelayControlServer = await makeServer();
    const staleClient: Client = await connect(staleServer);
    await handshake(staleClient);
    staleClient.send(request(9n, "once.test"));
    expect(await decision(staleClient)).toEqual({
      type: 2,
      id: 9n,
      verdict: 1,
      reason: "allowed",
    });
    staleClient.send(request(9n, "once.test"));
    await staleClient.expectClose();
  });

  it("denies pending decisions when the control link is lost", async () : Promise<void> => {
    const gate: Deferred<void> = deferred();
    const server: RelayControlServer = await makeServer({ assertNetwork: () : Promise<void> => gate.promise });
    const client: Client = await connect(server);
    await handshake(client);
    client.send(request(1n, "pending.test"));
    await eventually(() : boolean => server.pendingCount === 1);

    client.destroy();
    await client.expectClose();
    await eventually(() : boolean => server.pendingCount === 0);

    gate.resolve();
    await delay(5);
    expect(server.pendingCount).toBe(0);
  });

  it("accepts only one control connection for the run", async () : Promise<void> => {
    const server: RelayControlServer = await makeServer();
    const first: Client = await connect(server);
    await handshake(first);

    const second: Client = await connect(server);
    await second.expectClose();

    first.send(request(1n, "still.test"));
    expect(await decision(first)).toEqual({
      type: 2,
      id: 1n,
      verdict: 1,
      reason: "allowed",
    });

    first.destroy();
    await first.expectClose();
    await delay(5);

    const late: Client = await connect(server);
    await late.expectClose();
  });

  it("closes cleanly with a pending decision", async () : Promise<void> => {
    const gate: Deferred<void> = deferred();
    const server: RelayControlServer = await makeServer({ assertNetwork: () : Promise<void> => gate.promise });
    const client: Client = await connect(server);
    await handshake(client);
    client.send(request(1n, "pending.test"));
    await eventually(() : boolean => server.pendingCount === 1);
    const socketPath: string = server.socketPath;

    await server.close();
    await client.expectClose();
    gate.resolve();
    await delay(5);
    expect(server.pendingCount).toBe(0);
    expect(await pathExists(socketPath)).toBe(false);
    await server.close();
  });

  it("handles frames split across socket chunks", async () : Promise<void> => {
    const server: RelayControlServer = await makeServer();
    const client: Client = await connect(server);
    await handshake(client);
    const frame: Buffer<ArrayBufferLike> = request(9n, "partial.test");

    client.send(frame.subarray(0, 1));
    await delay(5);
    client.send(frame.subarray(1, 4));
    await delay(5);
    client.send(frame.subarray(4, -1));
    await delay(5);
    client.send(frame.subarray(-1));

    expect(await decision(client)).toEqual({
      type: 2,
      id: 9n,
      verdict: 1,
      reason: "allowed",
    });
  });
});
