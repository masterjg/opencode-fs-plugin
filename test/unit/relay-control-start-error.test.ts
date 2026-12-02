import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as NodeFs from "node:fs/promises";
import * as fs from "node:fs/promises";
import { RelayControlServer } from "../../src/core/relay-control.js";
import { makeRoot } from "../helpers.js";

interface FakeSocket {
  destroyed: number;
}

interface FakeState {
  listenError: Error;
  failSocketChmod: boolean;
  acceptOnListen: boolean;
  sockets: FakeSocket[];
  closed: number;
}

const state: FakeState = vi.hoisted<FakeState>(() : { listenError: Error; failSocketChmod: false; acceptOnListen: false; sockets: never[]; closed: number; } => ({
  listenError: new Error("listen failed"),
  failSocketChmod: false,
  acceptOnListen: false,
  sockets: [],
  closed: 0,
}));

vi.mock("node:fs/promises", async (importOriginal: <T = unknown>() => Promise<T>) : Promise<typeof NodeFs> => {
  const actual: typeof NodeFs = await importOriginal<typeof NodeFs>();
  return {
    ...actual,
    chmod: async (target: fs.FileHandle | string, mode: number) : Promise<void> => {
      // The private dir uses 0700; the socket uses 0600.
      if (mode === 0o600 && state.failSocketChmod) throw new Error("chmod denied");
      return actual.chmod(target as string, mode);
    },
  };
});

vi.mock("node:net", () : { createServer: (onConnection: (socket: FakeNodeSocket) => void) => FakeServer; } => {
  /** Minimal socket used by the fake server. */
  class FakeNodeSocket implements FakeSocket {
    destroyed: number = 0;

    /**
     * Ignores the no-delay request.
     *
     * @returns {this}
     */
    setNoDelay(): this {
      return this;
    }

    /**
     * Ignores listeners.
     *
     * @returns {this}
     */
    on(): this {
      return this;
    }

    /**
     * Reports a successful write without doing any I/O.
     *
     * @returns {boolean}
     */
    write(): boolean {
      return true;
    }

    /**
     * Ends the fake socket.
     *
     * @returns {this}
     */
    end(): this {
      return this;
    }

    /**
     * Records that the socket was destroyed.
     *
     * @returns {this}
     */
    destroy(): this {
      this.destroyed++;
      return this;
    }
  }

  /** Minimal server whose listen path is controlled by the test state. */
  class FakeServer {
    private readonly errorListeners: ((error: Error) => void)[] = [];
    private readonly onConnection: (socket: FakeNodeSocket) => void;

    /**
     * Stores the connection callback.
     *
     * @param {(socket: FakeNodeSocket) => void} onConnection
     */
    constructor(onConnection: (socket: FakeNodeSocket) => void) {
      this.onConnection = onConnection;
    }

    /**
     * Registers an error listener.
     *
     * @param {string} event
     * @param {(error: Error) => void} listener
     * @returns {this}
     */
    on(event: string, listener: (error: Error) => void): this {
      if (event === "error") this.errorListeners.push(listener);
      return this;
    }

    /**
     * Registers a one-time error listener.
     *
     * @param {string} event
     * @param {(error: Error) => void} listener
     * @returns {this}
     */
    once(event: string, listener: (error: Error) => void): this {
      if (event === "error") this.errorListeners.push(listener);
      return this;
    }

    /**
     * Ignores listener removal.
     *
     * @returns {this}
     */
    off(): this {
      return this;
    }

    // Emit to every registered listener, like a real server would, so the
    // server's swallow listener and the start() reject listener both run.
    /**
     * Emits an asynchronous listen error or accepts a connection.
     *
     * @param {string} _path
     * @param {() => void} [callback]
     * @returns {this}
     */
    listen(_path: string, callback?: () => void): this {
      if (state.acceptOnListen) {
        callback?.();
        const socket: FakeNodeSocket = new FakeNodeSocket();
        state.sockets.push(socket);
        this.onConnection(socket);
        return this;
      }
      queueMicrotask(() : void => {
        for (const listener of this.errorListeners) listener(state.listenError);
      });
      return this;
    }

    /**
     * Records the close and invokes the callback.
     *
     * @param {() => void} [callback]
     * @returns {this}
     */
    close(callback?: () => void): this {
      state.closed++;
      callback?.();
      return this;
    }
  }

  return { createServer: (onConnection: (socket: FakeNodeSocket) => void) : FakeServer => new FakeServer(onConnection) };
});

const roots: string[] = [];

beforeEach(() : void => {
  state.failSocketChmod = false;
  state.acceptOnListen = false;
  state.sockets.length = 0;
  state.closed = 0;
});

afterEach(async () : Promise<void> => {
  const sourceRoot: Iterable<string> = roots.splice(0);
  for (const root of sourceRoot) await fs.rm(root, { recursive: true, force: true });
});

describe("relay control start error", () : void => {
  it("rejects and removes its directory when listen emits an asynchronous error", async () : Promise<void> => {
    const baseDir: string = await makeRoot("relay-start-error-");
    roots.push(baseDir);
    const server: RelayControlServer = new RelayControlServer({
      runId: 1n,
      assertNetwork: async () : Promise<void> => { return; },
      baseDir,
    });

    await expect(server.start()).rejects.toMatchObject({
      code: "io",
      message: expect.stringMatching(/relay control server failed to start: listen failed/),
    });

    expect(await fs.readdir(baseDir)).toEqual([]);
    expect(server.socketPath).toBe("");
    expect(state.closed).toBe(1);
    // start() reset the flag, so close() after a failed start is a no-op.
    await server.close();
  });

  it("ends an accepted session and cleans up when the socket chmod fails", async () : Promise<void> => {
    const baseDir: string = await makeRoot("relay-start-error-");
    roots.push(baseDir);
    state.acceptOnListen = true;
    state.failSocketChmod = true;
    const server: RelayControlServer = new RelayControlServer({
      runId: 1n,
      assertNetwork: async () : Promise<void> => { return; },
      requestTimeoutMs: 60_000,
      baseDir,
    });

    await expect(server.start()).rejects.toMatchObject({
      code: "io",
      message: expect.stringMatching(/relay control server failed to start: chmod denied/),
    });

    expect(state.sockets).toHaveLength(1);
    expect(state.sockets.map((socket: FakeSocket): number => socket.destroyed)).toEqual([1]);
    expect(state.closed).toBe(1);
    expect(server.pendingCount).toBe(0);
    expect(server.decidedCount).toBe(0);
    expect(server.socketPath).toBe("");
    expect(await fs.readdir(baseDir)).toEqual([]);
  });
});
