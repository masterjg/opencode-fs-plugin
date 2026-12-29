import type { Ro } from '@/core/support/readonly/ro.js';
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

const proxyFs = (
  base: Ro<Runtime['fs']>,
  overrides: Readonly<Record<string, unknown>>,
): Ro<Runtime['fs']> => new Proxy(base, {
  get(target, property): unknown {
    if (typeof property === 'string' && property in overrides) {
      return overrides[property];
    }
    return Reflect.get(target, property);
  },
});

const pick = <T>(value: T | undefined, fallback: T): T => value ?? fallback;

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

const overrideRuntime = (
  runtime: Ro<Runtime>,
  overrides: Readonly<Record<string, unknown>>,
): Ro<Runtime> => wrap(runtime, { fs: proxyFs(runtime.fs, overrides) });

const withOverrides = (
  runtime: Ro<Runtime>,
  overrides?: Readonly<Record<string, unknown>>,
): Ro<Runtime> => {
  if (typeof overrides === 'undefined') {
    return runtime;
  }
  return overrideRuntime(runtime, overrides);
};

/** Shared runtime fixture overrides for fault injection. */
export const runtimeOverrideSupport = {
  overrideRuntime,
  proxyFs,
  withOverrides,
  wrap,
};
