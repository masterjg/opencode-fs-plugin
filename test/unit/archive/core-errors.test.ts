import { expect, it } from 'vitest';
import { FsErrorNormalizingRunner } from '@/core/archive/shared/fs-error-normalizing-runner.js';

it('wraps filesystem errors with a stable code', async (): Promise<void> => {
  const runner = new FsErrorNormalizingRunner();
  expect(await runner.run(async (): Promise<string> => await Promise.resolve('ok'))).toBe('ok');
  await expect(runner.run(async (): Promise<never> => {
    await Promise.resolve();
    throw new Error('boom');
  })).rejects.toMatchObject({ code: 'io', message: 'boom' });
});
