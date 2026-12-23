import type { DeepReadonly } from '../../src/core/readonly.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { runtimeEnv } from '../setup-runtime.js';

/**
 * Applies environment entries in order.
 *
 * @param entries - Name/value pairs; `undefined` deletes the name.
 */
const applyEnv = function applyEnv(entries: DeepReadonly<Iterable<readonly [string, string | undefined]>>): void {
  const env: NodeJS.ProcessEnv = runtimeEnv();
  for (const [name, value] of entries) {
    if (value === NO_VALUE) {
      Reflect.deleteProperty(env, name);
    } else {
      env[name] = value;
    }
  }
};

/**
 * Applies environment overrides for the duration of a callback.
 *
 * @param overrides - Entries to set; `undefined` deletes the name.
 * @param run - Callback run while the overrides are active.
 * @returns The callback result.
 */
export const withEnv = async function withEnv<T>(
  overrides: Readonly<Record<string, string | undefined>>,
  run: () => Promise<T>,
): Promise<T> {
  const saved: (readonly [string, string | undefined])[] = Object.keys(overrides).map(
    (name: string): [string, string | undefined] => [name, runtimeEnv()[name]],
  );
  applyEnv(Object.entries(overrides));
  try {
    return await run();
  } finally {
    applyEnv(saved);
  }
};

