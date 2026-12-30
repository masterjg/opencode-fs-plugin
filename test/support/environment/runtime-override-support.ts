import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

interface RuntimeParts {
  readonly clearTimeout?: Runtime['clearTimeout'];
  readonly fetch?: Runtime['fetch'];
  readonly filesystemId?: Runtime['filesystemId'];
  readonly fs?: Runtime['fs'];
  readonly homedir?: Runtime['homedir'];
  readonly now?: Runtime['now'];
  readonly randomBytes?: Runtime['randomBytes'];
  readonly setTimeout?: Runtime['setTimeout'];
  readonly tmpdir?: Runtime['tmpdir'];
  readonly umask?: Runtime['umask'];
}

/**
 * Handles the proxy fs operation.
 *
 * @param base The base input.
 * @param overrides The overrides input.
 * @returns The resulting value.
 */
const proxyFs = (
  base: Ro<Runtime['fs']>,
  overrides: Readonly<Record<string, unknown>>,
): Ro<Runtime['fs']> => new Proxy(base, {
  /**
   * Gets the configured value.
   *
   * @param target The target input.
   * @param property The property input.
   * @returns The resulting value.
   */
  get(target, property): unknown {
    if (typeof property === 'string' && property in overrides) {
      return overrides[property];
    }
    return Reflect.get(target, property);
  },
});

/**
 * Handles the pick operation.
 *
 * @param value The value input.
 * @param fallback The fallback input.
 * @returns The resulting value.
 */
const pick = <T>(value: T | undefined, fallback: T): T => value ?? fallback;

/**
 * Handles the wrap operation.
 *
 * @param runtime The runtime input.
 * @param parts The parts input.
 * @returns The resulting value.
 */
const wrap = (runtime: Ro<Runtime>, parts: Ro<RuntimeParts>): Ro<Runtime> => ({
  clearTimeout: pick(parts.clearTimeout, (handle: Ro<NodeJS.Timeout | undefined>): void => {
    runtime.clearTimeout(handle);
  }),
  env: runtime.env,
  fetch: pick(parts.fetch, runtime.fetch),
  filesystemId: pick(
    parts.filesystemId,
    async (full: string): Promise<string | undefined> => await runtime.filesystemId(full),
  ),
  fs: pick(parts.fs, runtime.fs),
  homedir: pick(parts.homedir, (): string => runtime.homedir()),
  now: pick(parts.now, (): number => runtime.now()),
  randomBytes: pick(parts.randomBytes, (size: number): Buffer => runtime.randomBytes(size)),
  setTimeout: pick(parts.setTimeout, (callback: () => void, ms?: number): NodeJS.Timeout => runtime.setTimeout(
    callback,
    ms,
  )),
  tmpdir: pick(parts.tmpdir, (): string => runtime.tmpdir()),
  umask: pick(parts.umask, (): number => runtime.umask()),
});

/**
 * Handles the override runtime operation.
 *
 * @param runtime The runtime input.
 * @param overrides The overrides input.
 * @returns The resulting value.
 */
const overrideRuntime = (
  runtime: Ro<Runtime>,
  overrides: Readonly<Record<string, unknown>>,
): Ro<Runtime> => wrap(runtime, { fs: proxyFs(runtime.fs, overrides) });

/**
 * Handles the with overrides operation.
 *
 * @param runtime The runtime input.
 * @param overrides The overrides input.
 * @returns The resulting value.
 */
const withOverrides = (
  runtime: Ro<Runtime>,
  overrides?: Readonly<Record<string, unknown>>,
): Ro<Runtime> => {
  if (typeof overrides === 'undefined') {
    return runtime;
  }
  return overrideRuntime(runtime, overrides);
};

/**
 * Shared runtime fixture overrides for fault injection.
 */
export const runtimeOverrideSupport = {
  overrideRuntime,
  proxyFs,
  withOverrides,
  wrap,
};
