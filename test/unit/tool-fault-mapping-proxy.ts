import type * as FsModuleImport from "node:fs/promises";
import { getRuntime, type Runtime } from "../../src/core/runtime.js";
import { magic0, magic1 } from "../magic-numbers.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { isRecord } from "../values.js";
import { NO_VALUE } from "../../src/core/absent.js";

type FsModule = typeof FsModuleImport;
type FsFunction = (...args: readonly unknown[]) => unknown;

export interface Fault {
  readonly code?: string;
  readonly op: string;
  readonly path?: string;
  skip?: number;
  readonly value?: unknown;
}

export interface FaultRuntime extends Runtime {
  faults: Fault[];
  fetchResponses: Response[];
  roots: string[];
}

/**
 * Checks whether a value carries the fault test state.
 *
 * @param value - Candidate state.
 * @returns True when the value has fault, response and root arrays.
 */
const hasFaultState = function hasFaultState(value: DeepReadonly<Record<string, unknown>>): boolean {
  return Array.isArray(value.faults) && Array.isArray(value.fetchResponses) && Array.isArray(value.roots);
};

/**
 * Narrows a runtime to one with fault injection state.
 *
 * @param value - Candidate runtime.
 * @returns True when the value is a fault runtime.
 */
export const isFaultRuntime = function isFaultRuntime(value: unknown): value is FaultRuntime {
  return isRecord(value) && hasFaultState(value);
};

/**
 * Returns the active fault runtime or throws.
 *
 * @returns The active fault runtime.
 */
export const faultRuntime = function faultRuntime(): FaultRuntime {
  const runtime: Runtime = getRuntime();
  if (!isFaultRuntime(runtime)) {throw new Error("fault runtime is unavailable");}
  return runtime;
};

/**
 * Checks whether a value is callable.
 *
 * @param value - Candidate value.
 * @returns True when the value is a function.
 */
const isFsFunction = function isFsFunction(value: unknown): value is FsFunction {
  return typeof value === "function";
};

/**
 * Checks whether a filesystem argument mentions a path fragment.
 *
 * @param value - Argument passed to a filesystem call.
 * @param needle - Path fragment to find.
 * @returns True when the argument contains the fragment.
 */
const includesText = function includesText(value: unknown, needle: string): boolean {
  if (typeof value === "string") {return value.includes(needle);}
  if (Buffer.isBuffer(value)) {return value.toString().includes(needle);}
  return false;
};

/**
 * Checks whether a queued fault matches a call.
 *
 * @param entry - Queued fault.
 * @param op - Filesystem operation name.
 * @param args - Arguments passed to the operation.
 * @returns True when the fault applies.
 */
const matchesFault = function matchesFault(entry: DeepReadonly<Fault>, op: string, args: readonly unknown[]): boolean {
  if (entry.op !== op) {return false;}
  const needle: string | undefined = entry.path;
  if (needle === NO_VALUE) {return true;}
  return args.some((arg: unknown): boolean => includesText(arg, needle));
};

/**
 * Takes the first matching fault, honoring skip counts.
 *
 * @param op - Filesystem operation name.
 * @param args - Arguments passed to the operation.
 * @returns The matching fault, if one is ready.
 */
const takeFault = function takeFault(op: string, args: readonly unknown[]): Fault | undefined {
  const runtime: Runtime = getRuntime();
  if (!isFaultRuntime(runtime)) {return NO_VALUE;}
  const faults: Fault[] = runtime.faults;
  const index: number = faults.findIndex((entry: DeepReadonly<Fault>): boolean => matchesFault(entry, op, args));
  if (index < magic0) {return NO_VALUE;}
  const matched: Fault | undefined = faults[index];
  if (matched === NO_VALUE) {return NO_VALUE;}
  const skip: number = matched.skip ?? magic0;
  if (skip > magic0) {
    matched.skip = skip - magic1;
    return NO_VALUE;
  }
  faults.splice(index, magic1);
  return matched;
};

/**
 * Wraps one filesystem function with fault handling.
 *
 * @param original - Actual filesystem function.
 * @param op - Filesystem operation name.
 * @returns The wrapped function.
 */
const wrapFunction = function wrapFunction(original: FsFunction, op: string): FsFunction {
  return (...args: readonly unknown[]): unknown => {
    const fault: Fault | undefined = takeFault(op, args);
    if (fault === NO_VALUE) {return Reflect.apply(original, NO_VALUE, [...args]);}
    const code: string | undefined = fault.code;
    if (code === NO_VALUE) {return Promise.resolve(fault.value);}
    return Promise.reject(Object.assign(new Error(code), { code }));
  };
};

/**
 * Wraps a filesystem module with fault-injecting proxies.
 *
 * @param actual - Actual filesystem module.
 * @returns The wrapped filesystem module.
 */
export const wrapFs = function wrapFs(actual: Readonly<FsModule>): FsModule {
  return new Proxy(actual, {
    get(target: DeepReadonly<FsModule>, property: string | symbol): unknown {
      const value: unknown = Reflect.get(target, property);
      if (typeof property !== "string" || !isFsFunction(value)) {return value;}
      return wrapFunction(value, property);
    },
  });
};
