import * as os from 'node:os';
import { expect, it } from 'vitest';
import { Digits } from '@/core/support/numbers/digits.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { systemRuntimeSupport } from '@support/runtime/system-runtime-support.js';
import { Values } from '@/core/support/numbers/values.js';

it('delegates platform operations to Node APIs', async (): Promise<void> => {
  await systemRuntimeSupport.withSystemRuntimeFile(async (runtime, file): Promise<void> => {
    expect(await runtime.fs.readFile(file, 'utf8')).toBe('hello');
    expect(runtime.env).toBe(process.env);
    expect(typeof runtime.fetch).toBe('function');
    expect(runtime.homedir()).toBe(os.homedir());
    expect(runtime.tmpdir()).toBe(os.tmpdir());
    expect(await runtime.filesystemId(file)).toBeUndefined();
    expect(typeof runtime.umask()).toBe('number');
    expect(runtime.now()).toBeGreaterThanOrEqual(Digits.zero);
    expect(runtime.randomBytes(Digits.one)).toHaveLength(Digits.one);
    expect(await systemRuntimeSupport.measureTimeout(runtime)).toBe(Digits.one);
    const handle: NodeJS.Timeout = runtime.setTimeout((): undefined => NO_VALUE, Values.ten);
    runtime.clearTimeout(handle);
    runtime.clearTimeout(NO_VALUE);
  });
});
