import { errorOf, isRecord } from "../values.js";
import { getRuntime, type Runtime } from "../../src/core/runtime.js";
import { magic0, magic1 } from "../magic-numbers.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { NO_VALUE } from "../../src/core/absent.js";

export interface FakeSocket {
  destroy: () => FakeSocket;
  destroyed: number;
  end: () => FakeSocket;
  on: () => FakeSocket;
  setNoDelay: () => FakeSocket;
  write: () => boolean;
}

export interface FakeState {
  acceptOnListen: boolean;
  closed: number;
  failSocketChmod: boolean;
  lastSocketPath: string;
  listenError: Error;
  sockets: FakeSocket[];
}

export interface FakeServer {
  close: (callback?: () => void) => FakeServer;
  listen: (socketPath: string, callback?: () => void) => FakeServer;
  off: () => FakeServer;
  on: (event: string, listener: (error: DeepReadonly<Error>) => void) => FakeServer;
  once: (event: string, listener: (error: DeepReadonly<Error>) => void) => FakeServer;
}

export interface RelayStartRuntime extends Runtime {
  startState: FakeState;
}

/**
 * Checks whether a value is a fake relay state.
 *
 * @param value - Candidate state.
 * @returns True when the value has all state fields.
 */
const isFakeState = function isFakeState(value: unknown): value is FakeState {
  return isRecord(value)
    && typeof value.acceptOnListen === "boolean"
    && typeof value.closed === "number"
    && typeof value.failSocketChmod === "boolean"
    && typeof value.lastSocketPath === "string"
    && value.listenError instanceof Error
    && Array.isArray(value.sockets);
};

/**
 * Checks whether a runtime carries fake relay state.
 *
 * @param value - Candidate runtime.
 * @returns True when the runtime is a start-error runtime.
 */
const isRelayStartRuntime = function isRelayStartRuntime(value: unknown): value is RelayStartRuntime {
  return isRecord(value) && isFakeState(value.startState);
};

/**
 * Returns the current test's fake relay state.
 *
 * @returns The mutable fake state.
 */
export const relayState = function relayState(): FakeState {
  const runtime: Runtime = getRuntime();
  if (!isRelayStartRuntime(runtime)) {throw new Error("relay start state is unavailable");}
  return runtime.startState;
};

/**
 * Creates the initial fake relay state.
 *
 * @returns A fresh fake state.
 */
const createStartState = function createStartState(): FakeState {
  return {
    acceptOnListen: false,
    closed: magic0,
    failSocketChmod: false,
    lastSocketPath: "",
    listenError: new Error("listen failed"),
    sockets: [],
  };
};

/**
 * Builds the per-test runtime with fake relay state.
 *
 * @returns The start-error runtime.
 */
export const startRuntime = function startRuntime(): RelayStartRuntime {
  const base: Runtime = getRuntime();
  return { ...base, startState: createStartState() };
};

/**
 * Creates one fake accepted socket.
 *
 * @returns The fake socket.
 */
const makeSocket = function makeSocket(): FakeSocket {
  const socket: FakeSocket = {
    destroy(): FakeSocket {
      this.destroyed += magic1;
      return this;
    },
    destroyed: magic0,
    end(): FakeSocket {return this;},
    on(): FakeSocket {return this;},
    setNoDelay(): FakeSocket {return this;},
    write(): boolean {return true;},
  };
  return socket;
};

/**
 * Creates one fake server whose listen path follows the test state.
 *
 * @param onConnection - Connection callback.
 * @returns The fake server.
 */
const makeServer = function makeServer(onConnection: (socket: DeepReadonly<FakeSocket>) => void): FakeServer {
  const errorListeners: ((error: DeepReadonly<Error>) => void)[] = [];
  const server: FakeServer = {
    close(callback?: () => void): FakeServer { relayState().closed += magic1; callback?.(); return this; },
    listen(socketPath: string, callback?: () => void): FakeServer {
      relayState().lastSocketPath = socketPath;
      if (relayState().acceptOnListen) {
        callback?.();
        const socket: FakeSocket = makeSocket();
        relayState().sockets.push(socket);
        onConnection(socket);
        return this;
      }
      queueMicrotask((): void => {
        for (const listener of errorListeners) {listener(relayState().listenError);}
      });
      return this;
    },
    off(): FakeServer {return this;},
    on(event: string, listener: (error: DeepReadonly<Error>) => void): FakeServer {
      if (event === "error") {errorListeners.push(listener);}
      return this;
    },
    once(event: string, listener: (error: DeepReadonly<Error>) => void): FakeServer {
      return this.on(event, listener);
    },
  };
  return server;
};

/**
 * Builds the mocked `node:net` module surface.
 *
 * @returns The mocked module exports.
 */
export const createNetMock = function createNetMock(): Record<string, unknown> {
  return {
    createServer: (onConnection: (socket: DeepReadonly<FakeSocket>) => void): FakeServer => makeServer(onConnection),
  };
};

/**
 * Awaits a rejection and returns its Error.
 *
 * @param pending - Promise expected to reject.
 * @returns The rejection reason as an Error.
 */
export const rejectionOf = async function rejectionOf(pending: DeepReadonly<Promise<unknown>>): Promise<Error> {
  let caught: unknown = NO_VALUE;
  try {
    await pending;
  } catch (error: unknown) {
    caught = error;
  }
  if (caught === NO_VALUE) {throw new Error("expected rejection");}
  return errorOf(caught);
};
