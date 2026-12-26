import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { expect, it } from 'vitest';
import { NO_VALUE } from '../../../src/core/support/absent/no-value.js';
import { ONE } from '../../../src/core/support/numbers/one.js';
import { SystemRuntime } from '../../../src/core/runtime/system-runtime.js';
import { TEN } from '../../../src/core/support/numbers/ten.js';
import { ZERO } from '../../../src/core/support/numbers/zero.js';

it('delegates platform operations to Node APIs', async (): Promise<void> => {
  const runtime = new SystemRuntime();
  const root: string = await fs.mkdtemp(path.join(os.tmpdir(), 'fs-system-runtime-'));
  try {
    const file: string = path.join(root, 'sample.txt');
    await runtime.fs.writeFile(file, 'hello');
    expect(await runtime.fs.readFile(file, 'utf8')).toBe('hello');
    expect(runtime.env).toBe(process.env);
    expect(typeof runtime.fetch).toBe('function');
    expect(runtime.homedir()).toBe(os.homedir());
    expect(runtime.tmpdir()).toBe(os.tmpdir());
    expect(typeof runtime.umask()).toBe('number');
    expect(runtime.now()).toBeGreaterThanOrEqual(ZERO);
    expect(runtime.randomBytes(ONE)).toHaveLength(ONE);
    const fired: number = await new Promise<number>((resolve: (value: number) => void): void => {
      runtime.setTimeout((): void => resolve(ONE), TEN);
    });
    expect(fired).toBe(ONE);
    const handle: NodeJS.Timeout = runtime.setTimeout((): undefined => NO_VALUE, TEN);
    runtime.clearTimeout(handle);
    runtime.clearTimeout(NO_VALUE);
  } finally {
    await fs.rm(root, { force: true, recursive: true });
  }
});
