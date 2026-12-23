import * as os from 'node:os';
import {
  describe,
  expect,
  it,
} from 'vitest';
import { getRuntime, type Runtime } from '../../src/core/runtime.js';
import {
  magic0,
  magic10000,
  magic4,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';

// Captured outside any per-test runtime, so these are the production defaults.
const defaults: Runtime = getRuntime();

describe('default runtime', (): void => {
  it('delegates to the process facilities', async (): Promise<void> => {
    expect(defaults.fs).toBeDefined();
    expect(defaults.env).toBe(process.env);
    expect(defaults.randomBytes(magic4)).toHaveLength(magic4);
    expect(defaults.tmpdir()).toBe(os.tmpdir());
    expect(defaults.homedir()).toBe(os.homedir());
    expect(defaults.umask()).toBeGreaterThanOrEqual(magic0);
    expect(defaults.now()).toBeGreaterThan(magic0);
    const response: Response = await defaults.fetch('data:text/plain,ok');
    expect(await response.text()).toBe('ok');
    await new Promise<void>((resolve: (value: DeepReadonly<void | PromiseLike<void>>) => void): void => {
      const handle: NodeJS.Timeout = defaults.setTimeout(resolve, magic10000);
      defaults.clearTimeout(handle);
      resolve();
    });
  });
});
