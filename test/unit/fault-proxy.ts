import type * as FsModuleImport from 'node:fs/promises';
import { getRuntime, type Runtime } from '../../src/core/runtime.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { isRecord } from '../values.js';
import { mv } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';

type FsModule = typeof FsModuleImport;
type FsFunction = (...args: readonly unknown[]) => unknown;

export interface Fault {
  readonly code?: string;
  readonly op: string;
  readonly path?: string;
  skip?: number;
  readonly value?: unknown;
}

export type FaultRuntime = Runtime & {
  faults: Fault[];
  fetchResponses: Response[];
  roots: string[];
};

const isFaultRuntime = function isFaultRuntime(value: unknown): value is FaultRuntime {
  const record: DeepReadonly<Record<string, unknown>> | undefined = isRecord(value) ? value : NO_VALUE;
  if (record === NO_VALUE) {
    return false;
  }
  const arrays: readonly boolean[] = [
    Array.isArray(record.faults),
    Array.isArray(record.fetchResponses),
    Array.isArray(record.roots),
  ];
  const valid: boolean = arrays.every(Boolean);
  return valid;
};

/** Returns the active fault runtime or throws. */
export const faultRuntime = function faultRuntime(): FaultRuntime {
  const runtime: Runtime = getRuntime();
  if (isFaultRuntime(runtime)) {
    return runtime;
  }
  const message: string = 'fault runtime is unavailable';
  throw new Error(message);
};

const isFsFunction = (value: unknown): value is FsFunction => {
  const typeName: string = Object.prototype.toString.call(value);
  const matches: boolean = typeName.endsWith('Function]');
  return matches;
};

const matchesFault = (entry: DeepReadonly<Fault>, op: string, args: readonly unknown[]): boolean => {
  if (entry.op !== op) {
    return false;
  }
  if (entry.path === NO_VALUE) {
    return true;
  }
  return args.some((arg: unknown): boolean => {
    const text: string = typeof arg === 'string' || Buffer.isBuffer(arg) ? arg.toString() : '';
    return text.includes(entry.path ?? '');
  });
};

const takeFault = function takeFault(op: string, args: readonly unknown[]): Fault | undefined {
  const runtime: Runtime = getRuntime();
  if (!isFaultRuntime(runtime)) {
    return NO_VALUE;
  }
  const faults: Fault[] = runtime.faults;
  const index: number = faults.findIndex((entry: DeepReadonly<Fault>): boolean => matchesFault(
    entry,
    op,
    args,
  ));
  const matched: Fault | undefined = index < mv('magic0') ? NO_VALUE : faults[index];
  if (matched === NO_VALUE) {
    return NO_VALUE;
  }
  const skip: number = matched.skip ?? mv('magic0');
  if (skip > mv('magic0')) {
    matched.skip = skip - mv('magic1');
    return NO_VALUE;
  }
  faults.splice(index, mv('magic1'));
  return matched;
};

const wrapFunction = function wrapFunction(original: FsFunction, op: string): FsFunction {
  return (...args: readonly unknown[]): unknown => {
    const fault: Fault | undefined = takeFault(op, args);
    if (fault === NO_VALUE) {
      return Reflect.apply(
        original,
        NO_VALUE,
        [...args],
      );
    }
    const code: string | undefined = fault.code;
    return code === NO_VALUE ? Promise.resolve(fault.value) : Promise.reject(Object.assign(new Error(code), { code }));
  };
};

/** Wraps a filesystem module with fault-injecting proxies. */
export const wrapFs = function wrapFs(actual: Readonly<FsModule>): FsModule {
  return new Proxy(actual, {
    get(target: DeepReadonly<FsModule>, property: string | symbol): unknown {
      const value: unknown = Reflect.get(target, property);
      return typeof property !== 'string' || !isFsFunction(value) ? value : wrapFunction(value, property);
    },
  });
};
