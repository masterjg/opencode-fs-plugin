import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { TestRuntime } from '@support/test-runtime.js';

const overrideRuntime = (
  runtime: Ro<TestRuntime>,
  overrides: Readonly<Record<string, unknown>>,
): Ro<Runtime> => {
  const fs = new Proxy(runtime.fs, {
    get(target, property): unknown {
      if (typeof property === 'string' && property in overrides) {
        return overrides[property];
      }
      return Reflect.get(target, property);
    },
  });
  return {
    clearTimeout: (handle: Ro<NodeJS.Timeout | undefined>): void => runtime.clearTimeout(handle),
    env: runtime.env,
    fetch: runtime.fetch,
    fs,
    homedir: (): string => runtime.homedir(),
    now: (): number => runtime.now(),
    randomBytes: (size: number): Buffer => runtime.randomBytes(size),
    setTimeout: (callback: () => void, ms?: number): NodeJS.Timeout => runtime.setTimeout(
      callback,
      ms,
    ),
    tmpdir: (): string => runtime.tmpdir(),
    umask: (): number => runtime.umask(),
  };
};

/** Shared runtime fixture overrides for fault injection. */
export const runtimeOverrideSupport = { overrideRuntime };
