import { aroundEach, describe, expect, it, vi } from "vitest";
import * as fs from "node:fs/promises";
import { RelayControlServer } from "../../src/core/relay-control.js";
import { getRuntime, withRuntime, type Runtime } from "../../src/core/runtime.js";
import { makeRoot } from "../helpers.js";
import { runtimeRoots } from "../setup-runtime.js";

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

vi.mock("node:net", async () : Promise<{ createServer: (onConnection: (socket: FakeNodeSocket) => void) => FakeServer; }> => {
  const { getRuntime: runtime } = await import("../../src/core/runtime.js");
  /**
   * Returns the current test's fake relay state.
   *
   * @returns
   */
  const state = (): FakeState => (runtime() as RelayStartRuntime).startState;

  /** Minimal socket used by the fake server. */
  class FakeNodeSocket implements FakeSocket {
    destroyed: number = 0;

    /**
     * Ignores the no-delay request.
     *
     * @returns
     */
    setNoDelay(): this {
      return this;
    }

    /**
     * Ignores listeners.
     *
     * @returns
     */
    on(): this {
      return this;
    }

    /**
     * Reports a successful write without doing any I/O.
     *
     * @returns
     */
    write(): boolean {
      return true;
    }

    /**
     * Ends the fake socket.
     *
     * @returns
     */
    end(): this {
      return this;
    }

    /**
     * Records that the socket was destroyed.
     *
     * @returns
     */
    destroy(): this {
      this.destroyed++;
      return this;
    }
  }

  /** Minimal server whose listen path is controlled by the test state(). */
  class FakeServer {
    private readonly errorListeners: ((error: Error) => void)[] = [];
    private readonly onConnection: (socket: FakeNodeSocket) => void;

    /**
     * Stores the connection callback.
     *
     * @param onConnection -
     */
    constructor(onConnection: (socket: FakeNodeSocket) => void) {
      this.onConnection = onConnection;
    }

    /**
     * Registers an error listener.
     *
     * @param event -
     * @param listener -
     * @returns
     */
    on(event: string, listener: (error: Error) => void): this {
      if (event === "error") this.errorListeners.push(listener);
      return this;
    }

    /**
     * Registers a one-time error listener, as a bound alias of on().
     *
     * @param event - Event name.
     * @param listener - Error listener.
     * @returns This server.
     */
    readonly once: (event: string, listener: (error: Error) => void) => this = (event: string, listener: (error: Error) => void) : this => this.on(event, listener);

    /**
     * Ignores listener removal.
     *
     * @returns
     */
    off(): this {
      return this;
    }

    // Emit to every registered listener, like a real server would, so the
    // server's swallow listener and the start() reject listener both run.
    /**
     * Emits an asynchronous listen error or accepts a connection.
     *
     * @param _path -
     * @param callback -
     * @returns
     */
    listen(_path: string, callback?: () => void): this {
      if (state().acceptOnListen) {
        callback?.();
        const socket: FakeNodeSocket = new FakeNodeSocket();
        state().sockets.push(socket);
        this.onConnection(socket);
        return this;
      }
      queueMicrotask(() : void => {
        for (const listener of this.errorListeners) listener(state().listenError);
      });
      return this;
    }

    /**
     * Records the close and invokes the callback.
     *
     * @param callback -
     * @returns
     */
    close(callback?: () => void): this {
      state().closed++;
      callback?.();
      return this;
    }
  }

  return { createServer: (onConnection: (socket: FakeNodeSocket) => void) : FakeServer => new FakeServer(onConnection) };
});

interface RelayStartRuntime extends Runtime {
  startState: FakeState;
}

aroundEach(async (runTest: () => Promise<void>) : Promise<void> => {
  await withRuntime(
    {
      ...getRuntime(),
      startState: {
        listenError: new Error("listen failed"),
        failSocketChmod: false,
        acceptOnListen: false,
        sockets: [],
        closed: 0,
      },
    } as RelayStartRuntime,
    runTest,
  );
});

/**
 * Network assertion that allows every resource.
 *
 * @returns Nothing.
 */
const noopAssertNetwork: (resource: string) => Promise<void> = async () : Promise<void> => { return; };

describe("relay control start error", () : void => {
  it("rejects and removes its directory when listen emits an asynchronous error", async () : Promise<void> => {
    state().listenError = new Error("listen failed");
    const baseDir: string = await freshRoot();
    const server: RelayControlServer = new RelayControlServer({ runId: 1n, assertNetwork: noopAssertNetwork, baseDir });

    await expect(server.start()).rejects.toMatchObject({
      code: "io",
      message: expect.stringMatching(/relay control server failed to start: listen failed/),
    });

    expect(await fs.readdir(baseDir)).toEqual([]);
    expect(server.socketPath).toBe("");
    expect(state().closed).toBe(1);
    // start() reset the flag, so close() after a failed start is a no-op.
    await server.close();
  });

  const requestTimeoutMs: number = 60_000;

  it("ends an accepted session and cleans up when the socket chmod fails", async () : Promise<void> => {
    state().acceptOnListen = true;
    state().failSocketChmod = true;
    const baseDir: string = await freshRoot();
    const server: RelayControlServer = new RelayControlServer({ runId: 1n, assertNetwork: noopAssertNetwork, baseDir, requestTimeoutMs });

    const base: Runtime = getRuntime();
    const faultFs: typeof fs = new Proxy(base.fs, {
      get: (target: typeof fs, property: string | symbol): unknown => {
        if (property === "chmod") {
          return async (targetPath: fs.FileHandle | string, mode: number) : Promise<void> => {
            if (mode === 0o600 && state().failSocketChmod) throw new Error("chmod denied");
            await target.chmod(targetPath as string, mode);
          };
        }
        return Reflect.get(target, property);
      },
    });
    await expect(
      withRuntime({ ...base, fs: faultFs }, () : Promise<string> => server.start()),
    ).rejects.toMatchObject({
      code: "io",
      message: expect.stringMatching(/relay control server failed to start: chmod denied/),
    });

    expect(state().sockets).toHaveLength(1);
    expect(state().sockets.map((socket: FakeSocket): number => socket.destroyed)).toEqual([1]);
    expect(state().closed).toBe(1);
    expect(server.pendingCount).toBe(0);
    expect(server.decidedCount).toBe(0);
    expect(server.socketPath).toBe("");
    expect(await fs.readdir(baseDir)).toEqual([]);
  });
});

/**
 * Returns the current test's fake relay state.
 *
 * @returns
 */
function state(): FakeState {
  return (getRuntime() as RelayStartRuntime).startState;
}

/**
 * Creates a temporary root that the runtime removes after the test.
 *
 * @returns The temporary directory.
 */
async function freshRoot(): Promise<string> { const baseDir: string = await makeRoot("relay-start-error-"); runtimeRoots().push(baseDir); return baseDir; }
