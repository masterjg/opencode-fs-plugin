import { expect, it } from 'vitest';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { LineParser as MountInfoLineParser } from '@/core/fs/mountinfo/line-parser.js';
import { ProcMountInfoReader } from '@/core/fs/mountinfo/proc-mount-info-reader.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';
import { withTestRuntime } from '@support/with-test-runtime.js';

it('parses mountinfo rows and octal escapes', (): void => {
  const parser = new MountInfoLineParser();
  expect(parser.parse('36 25 0:32 / /mnt/data rw,relatime shared:1 - ext4 /dev/sda1 rw')).toEqual({
    fsType: 'ext4',
    options: 'rw,relatime',
    source: '/dev/sda1',
    target: '/mnt/data',
  });
  expect(parser.parse('36 25 0:32 / /mnt/with\\040space\\011tab rw - tmpfs tmpfs rw').target)
    .toBe('/mnt/with space\ttab');
  expect(parser.parse('36 25 0:32 / /plain rw - tmpfs tmpfs rw').source).toBe('tmpfs');
});

it('reads mountinfo text and maps read failures', async (): Promise<void> => {
  await withTestRuntime(async (runtime): Promise<void> => {
    const okRuntime = runtimeOverrideSupport.overrideRuntime(runtime, {
      /**
       * Reads the file.
       *
       * @returns The resulting value.
       */
      readFile: async (): Promise<string> => await Promise.resolve('mount line'),
    });
    expect(await new ProcMountInfoReader().read(okRuntime)).toBe('mount line');
    const reader = new ProcMountInfoReader(new ErrnoErrorNormalizer());
    const failing = runtimeOverrideSupport.overrideRuntime(runtime, {
      /**
       * Reads the file.
       *
       * @returns The resulting value.
       */
      readFile: async (): Promise<string> => await Promise.reject(Object.assign(
        new Error('denied'),
        { code: 'EACCES' },
      )),
    });
    await expect(reader.read(failing)).rejects.toMatchObject({ code: 'access' });
  });
});
