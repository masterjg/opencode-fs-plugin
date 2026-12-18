import { magic1000, magic2 } from "../magic-numbers.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { setTimeout as sleep } from "node:timers/promises";

export interface Deferred<T> {
  readonly promise: Promise<T>;
  reject: (error: unknown) => void;
  resolve: (value: T) => void;
}

/**
 * Creates a promise with externally accessible settle functions.
 *
 * @returns The promise together with its settle handles.
 */
export const deferred = function deferred<T>(): Deferred<T> {
  const gate: PromiseWithResolvers<T> = Promise.withResolvers<T>();
  return { promise: gate.promise, reject: gate.reject, resolve: gate.resolve };
};

/**
 * Waits for a fixed number of milliseconds.
 *
 * @param ms - Delay in milliseconds.
 * @returns A promise settled after the delay.
 */
export const delay = async function delay(ms: number): Promise<void> {
  await sleep(ms);
};

/**
 * Polls a predicate until it holds or the timeout expires.
 *
 * @param check - Predicate that must become true.
 * @param timeoutMs - Longest time to keep polling.
 * @param deadline - Absolute deadline for this poll.
 */
export const eventually = async function eventually(check: () => boolean, timeoutMs: number = magic1000, deadline: number = Date.now() + timeoutMs): Promise<void> {
  if (check()) {return;}
  if (Date.now() > deadline) {throw new Error("condition was not reached in time");}
  await delay(magic2);
  await eventually(check, timeoutMs, deadline);
};

export type NetworkAssert = (resource: string) => Promise<void>;

/**
 * Builds an assertNetwork that records resources and gates each one.
 *
 * @param gates - Map the gates are published into.
 * @param record - Optional resource recorder.
 * @returns An assertion that blocks until its resource gate settles.
 */
export const gatedNetwork = function gatedNetwork(gates: DeepReadonly<Map<string, Deferred<void>>>, record?: (resource: string) => void): NetworkAssert {
  return async (resource: string): Promise<void> => {
    if (typeof record !== "undefined") {record(resource);}
    const gate: Deferred<void> = deferred();
    gates.set(resource, gate);
    await gate.promise;
  };
};

/**
 * Returns the gate registered for a resource.
 *
 * @param gates - Map the gates were published into.
 * @param resource - Resource whose gate is wanted.
 * @returns The registered gate.
 */
export const gateFor = function gateFor(gates: DeepReadonly<Map<string, Deferred<void>>>, resource: string): Deferred<void> {
  const gate: Deferred<void> | undefined = gates.get(resource);
  if (typeof gate === "undefined") {throw new Error(`missing ${resource} gate`);}
  return gate;
};
