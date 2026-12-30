import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';
import { MountPointResolver as StatMountPointResolver } from '@/tools/filesystem/inspect/stat/mount-point-resolver.js';
import { withTestRuntime } from '@support/with-test-runtime.js';

const MOUNTINFO = [
  '1 0 8:1 / / rw - ext4 /dev/sda1 rw',
  '3 2 8:3 / /mnt/data rw - ext4 /dev/sda3 rw',
  '2 1 8:2 / /mnt rw - ext4 /dev/sda2 rw',
  '4 3 8:4 / /mnt/data/escaped\\040dir rw - ext4 /dev/sda4 rw',
  'short',
  '',
].join('\n');

it('resolves the longest mount point and caches mountinfo reads', async (): Promise<void> => {
  await withTestRuntime(async (runtime): Promise<void> => {
    const resolver = new StatMountPointResolver();
    const overridden = runtimeOverrideSupport.overrideRuntime(runtime, {
      /**
       * Reads the file.
       *
       * @returns The resulting value.
       */
      readFile: async (): Promise<string> => await Promise.resolve(MOUNTINFO),
    });
    expect(await resolver.resolve(overridden, '/mnt/data/file')).toBe('/mnt/data');
    expect(await resolver.resolve(overridden, '/mnt/data')).toBe('/mnt/data');
    expect(await resolver.resolve(overridden, '/mnt/data/escaped dir/x'))
      .toBe('/mnt/data/escaped dir');
    expect(await resolver.resolve(overridden, '/mnt/datax')).toBe('/mnt');
    expect(await resolver.resolve(overridden, '/mnt')).toBe('/mnt');
    expect(await resolver.resolve(overridden, '/unmatched')).toBe('/');
  });
});

it('falls back to the root when mountinfo reading fails', async (): Promise<void> => {
  await withTestRuntime(async (runtime): Promise<void> => {
    const overrides = {
      readFile: errorSupport.failingFs('EACCES', 'denied'),
    };
    const overridden = runtimeOverrideSupport.overrideRuntime(runtime, overrides);
    expect(await new StatMountPointResolver().resolve(overridden, '/mnt/data')).toBe('/');
  });
});
