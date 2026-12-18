import type * as net from "node:net";
import { BIGINT_ZERO, NUMBER_5000, NUMBER_60000, ONE, ZERO } from "./numbers.js";
import { errorMessage, FsError } from "./errors.js";
import type { DeepReadonly } from "./readonly.js";
import { HEX_FFFFFFFFFFFFFFFF_BIGINT } from "./numbers-base.js";
import { NO_VALUE } from "./absent.js";
import type { RelayFrameReader } from "./relay-protocol.js";

export const RELAY_CONTROL_MAX_INFLIGHT: number = 64;
/**
 * Completed decision ids retained to reject a replay. procage allocates ids
 * monotonically and never reuses one, so only a recent duplicate can be a
 * protocol error; older ids are forgotten to keep a long run's memory
 * bounded. The Rust client keeps its own bounded late-answer queue.
 */
export const RELAY_CONTROL_DECIDED_HISTORY: number = 1024;
/** Prompts are interactive, so the default timeout is generous; it is a deny. */
export const TIMEOUT_MS: { readonly handshake: number ;readonly request: number; } = { handshake: NUMBER_5000, request: NUMBER_60000 };

export const DIR_PREFIX: string = "opencode-relay-";
export const SOCKET_NAME: string = "control.sock";
export const MAX_TIMER_MS: number = 2_147_483_647;

/**
 * Swallows listener errors that are already reflected in other state.
 *
 * @returns Undefined.
 */
export const ignoreListenerError= (): undefined => NO_VALUE;

/**
 * Waits for a server to start listening.
 *
 * @param server - Server to listen.
 * @param socketPath - Unix socket path.
 * @returns Resolves once listening.
 */
export const listenServer= async function listenServer(server: DeepReadonly<net.Server>, socketPath: string): Promise<void> {
  await new Promise<void>((resolve: (value: DeepReadonly<void | PromiseLike<void>>) => void, reject: (reason?: unknown) => void) : void => {
    const onError: (error: unknown) => void = (error: unknown): void => {
      reject(new Error(errorMessage(error), { cause: error }));
    };
    server.once("error", onError);
    server.listen(socketPath, () : void => {
      server.off("error", onError);
      resolve();
    });
  });
};

/**
 * Closes a server and waits until its handle is released.
 *
 * @param server - Server to close.
 * @returns Resolves once closed.
 */
export const closeServer= async function closeServer(server: DeepReadonly<net.Server>): Promise<void> {
  await new Promise<void>((resolve: (value: DeepReadonly<void | PromiseLike<void>>) => void) : void => {
    server.close(() : void => { resolve(); });
  });
};

export interface RelayControlOptions {
  /** Injected permission assertion; rejection is a deny. */
  readonly assertNetwork: (resource: string) => Promise<void>;
  /** Parent for the per-run 0700 directory. Defaults to `os.tmpdir()`. */
  readonly baseDir?: string;
  /** Time allowed for HELLO after connect; a timeout closes the control link. */
  readonly handshakeTimeoutMs?: number;
  /** Concurrent decisions allowed before further requests are denied. */
  readonly maxInflight?: number;
  /** Per-decision timeout; a timeout is a deny. */
  readonly requestTimeoutMs?: number;
  /** The run id HELLO must carry and HELLO_ACK echoes. */
  readonly runId: bigint;
}

export interface PendingDecision {
  readonly timer: NodeJS.Timeout;
}

export interface ControlSession {
  /** In-flight decisions by request id, each carrying its own timeout timer. */
  readonly active: Map<bigint, PendingDecision>;
  /** Recent completed ids, oldest first, bounded by the history cap. */
  readonly decided: Map<bigint, true>;
  /** Closes the link when HELLO never arrives in time. */
  readonly handshakeTimer: NodeJS.Timeout;
  readonly reader: RelayFrameReader;
  readonly socket: DeepReadonly<net.Socket>;
}

/**
 * @param runId -
 * @returns
 */
export const normalizeRunId = function normalizeRunId(runId: bigint): bigint {
  if (runId < BIGINT_ZERO || runId > HEX_FFFFFFFFFFFFFFFF_BIGINT) {
    throw new FsError("relay control runId must be an unsigned 64-bit integer.", "invalid");
  }
  return runId;
};

/**
 * @param value - Caller-supplied option value.
 * @param fallback - Default used when the option is absent.
 * @param max - Largest accepted value; the minimum is always one.
 * @param name - Option name used in the error.
 * @returns The validated integer.
 */
export const integerOption = function integerOption(value: number | undefined, fallback: number, max: number, name: string): number {
  if (typeof value === "undefined") {return fallback;}
  if (!Number.isInteger(value) || value < ONE || value > max) {
    throw new FsError(`relay control ${name} must be an integer between 1 and ${String(max)}.`, "invalid");
  }
  return value;
};

/**
 * @param error -
 * @returns
 */
export const denyReason = function denyReason(error: unknown): string {
  const text: string = errorMessage(error).trim();
  return text.length === ZERO ? "permission denied" : text;
};
