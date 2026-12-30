import { expect, it } from 'vitest';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';
import {
  FilesystemFormatter as StatFilesystemFormatter,
} from '@/tools/filesystem/inspect/stat/filesystem-formatter.js';
import { withTestRuntime } from '@support/with-test-runtime.js';

const EXT4_MAGIC = 0xef53;

const FILESYSTEM_ID = 'a47c23e957fb14f2';

const UNIT_STATFS_VALUE = 1;

const STATFS = {
  bavail: UNIT_STATFS_VALUE,
  bfree: UNIT_STATFS_VALUE,
  blocks: UNIT_STATFS_VALUE,
  bsize: UNIT_STATFS_VALUE,
  ffree: UNIT_STATFS_VALUE,
  files: UNIT_STATFS_VALUE,
  frsize: UNIT_STATFS_VALUE,
  type: EXT4_MAGIC,
};

/**
 * Overrides statfs with synthetic ext4 filesystem statistics.
 *
 * @param runtime The runtime input.
 * @returns The resulting value.
 */
const withStatfs = function withStatfs(runtime: Ro<Runtime>): Ro<Runtime> {
  return runtimeOverrideSupport.overrideRuntime(runtime, {
    /**
     * Handles the statfs operation.
     *
     * @returns The resulting value.
     */
    statfs: async (): Promise<unknown> => await Promise.resolve(STATFS),
  });
};

it('falls back to filesystem type magic when runtime ID is unavailable', async (): Promise<void> => {
  await withTestRuntime(async (runtime): Promise<void> => {
    const output = await new StatFilesystemFormatter().format(
      withStatfs(runtime),
      'alpha',
      '/work/alpha',
      {},
    );
    expect(output).toContain('ID: ef53');
  });
});

it('formats runtime filesystem IDs for default output and %i', async (): Promise<void> => {
  await withTestRuntime(async (runtime): Promise<void> => {
    const withId = runtimeOverrideSupport.wrap(withStatfs(runtime), {
      /**
       * Handles the filesystem id operation.
       *
       * @returns The resulting value.
       */
      filesystemId: async (): Promise<string | undefined> => await Promise.resolve(FILESYSTEM_ID),
    });
    const formatter = new StatFilesystemFormatter();
    const plain = await formatter.format(
      withId,
      'alpha',
      '/work/alpha',
      {},
    );
    expect(plain).toContain(`ID: ${FILESYSTEM_ID}`);
    const formatted = await formatter.format(withId, 'alpha', '/work/alpha', {
      format: '%n|%T|%t|%i',
    });
    expect(formatted).toBe(`alpha|ext4|ef53|${FILESYSTEM_ID}`);
  });
});
