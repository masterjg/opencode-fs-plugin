import * as os from 'node:os';
import { expect, it } from 'vitest';
import { NO_VALUE } from '@/core/support/no-value.js';
import { systemRuntimeSupport } from '@support/runtime/system-runtime-support.js';

const UNIX_EPOCH_MS = 0;
const RANDOM_BYTE_COUNT = 1;
const TIMEOUT_RESULT = 1;
const TIMEOUT_DELAY_MS = 10;

it('delegates platform operations to Node APIs', async (): Promise<void> => {
  await systemRuntimeSupport.withSystemRuntimeFile(async (runtime, file): Promise<void> => {
    expect(await runtime.fs.readFile(file, 'utf8')).toBe('hello');
    expect(runtime.env).toBe(process.env);
    expect(typeof runtime.fetch).toBe('function');
    expect(runtime.homedir()).toBe(os.homedir());
    expect(runtime.tmpdir()).toBe(os.tmpdir());
    expect(await runtime.filesystemId(file)).toBeUndefined();
    expect(typeof runtime.umask()).toBe('number');
    expect(runtime.now()).toBeGreaterThanOrEqual(UNIX_EPOCH_MS);
    expect(runtime.randomBytes(RANDOM_BYTE_COUNT)).toHaveLength(RANDOM_BYTE_COUNT);
    expect(await systemRuntimeSupport.measureTimeout(runtime)).toBe(TIMEOUT_RESULT);
    const handle: NodeJS.Timeout = runtime.setTimeout((): undefined => NO_VALUE, TIMEOUT_DELAY_MS);
    runtime.clearTimeout(handle);
    runtime.clearTimeout(NO_VALUE);
  });
});
