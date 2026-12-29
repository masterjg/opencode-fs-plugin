import * as os from 'node:os';
import { expect, it } from 'vitest';
import { NO_VALUE } from '@/core/support/no-value.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { systemRuntimeSupport } from '@support/runtime/system-runtime-support.js';
import { TEN } from '@/core/support/numbers/values/ten.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

it('delegates platform operations to Node APIs', async (): Promise<void> => {
  await systemRuntimeSupport.withSystemRuntimeFile(async (runtime, file): Promise<void> => {
    expect(await runtime.fs.readFile(file, 'utf8')).toBe('hello');
    expect(runtime.env).toBe(process.env);
    expect(typeof runtime.fetch).toBe('function');
    expect(runtime.homedir()).toBe(os.homedir());
    expect(runtime.tmpdir()).toBe(os.tmpdir());
    expect(await runtime.filesystemId(file)).toBeUndefined();
    expect(typeof runtime.umask()).toBe('number');
    expect(runtime.now()).toBeGreaterThanOrEqual(ZERO);
    expect(runtime.randomBytes(ONE)).toHaveLength(ONE);
    expect(await systemRuntimeSupport.measureTimeout(runtime)).toBe(ONE);
    const handle: NodeJS.Timeout = runtime.setTimeout((): undefined => NO_VALUE, TEN);
    runtime.clearTimeout(handle);
    runtime.clearTimeout(NO_VALUE);
  });
});
