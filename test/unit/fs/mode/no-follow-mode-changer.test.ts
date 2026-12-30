import * as path from 'node:path';
import { expect, it } from 'vitest';
import { DirectoryHandleModeChanger } from '@/core/fs/mode/directory-handle-mode-changer.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { FsError } from '@/core/errors/fs-error.js';
import { changerSupport as modeChangerSupport } from '@support/fs/mode/changer-support.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';

const OWNER_ONLY_DIRECTORY_MODE: number = Number('0o700');

const PERMISSION_BITS_MODULUS: number = Number('0o1000');

/**
 * Handles the denied operation.
 *
 * @returns The resulting value.
 */
const denied = (): Error => Object.assign(new Error('denied'), { code: 'EACCES' });

/**
 * Handles the io error operation.
 *
 * @returns The resulting value.
 */
const ioError = (): Error => Object.assign(new Error('io failed'), { code: 'EIO' });

/**
 * Handles the denied open operation.
 */
const deniedOpen = async (): Promise<never> => {
  await Promise.resolve();
  throw denied();
};

it('changes directory mode through a no-follow handle', async (): Promise<void> => {
  await modeChangerSupport.withChanger(async (runtime, root, changer): Promise<void> => {
    await changer.change(root, OWNER_ONLY_DIRECTORY_MODE);
    expect((await runtime.fs.stat(root)).mode % PERMISSION_BITS_MODULUS).toBe(OWNER_ONLY_DIRECTORY_MODE);
  });
});

it('falls back to lstat and chmod when opening is denied', async (): Promise<void> => {
  await modeChangerSupport.withChanger(async (runtime, root): Promise<void> => {
    const dir: string = path.join(root, 'dir');
    await runtime.fs.mkdir(dir);
    const override = runtimeOverrideSupport.overrideRuntime(runtime, { open: deniedOpen });
    const changer = new DirectoryHandleModeChanger(override, new ErrnoErrorNormalizer());
    await changer.change(dir, OWNER_ONLY_DIRECTORY_MODE);
    expect((await runtime.fs.stat(dir)).mode % PERMISSION_BITS_MODULUS).toBe(OWNER_ONLY_DIRECTORY_MODE);
  });
});

it('rejects non-directory fallback targets with an archive error', async (): Promise<void> => {
  await modeChangerSupport.withChanger(async (runtime, root): Promise<void> => {
    const file: string = path.join(root, 'file');
    await runtime.fs.writeFile(file, 'x');
    const changer = new DirectoryHandleModeChanger(
      runtimeOverrideSupport.overrideRuntime(runtime, { open: deniedOpen }),
      new ErrnoErrorNormalizer(),
    );
    await expect(changer.change(file, OWNER_ONLY_DIRECTORY_MODE)).rejects.toBeInstanceOf(FsError);
    await expect(changer.change(file, OWNER_ONLY_DIRECTORY_MODE)).rejects.toMatchObject({ code: 'archive' });
  });
});

/**
 * Handles the io failure operation.
 */
const ioFailure = async (): Promise<never> => {
  await Promise.resolve();
  throw ioError();
};

it('maps non-EACCES open and fallback chmod failures to io errors', async (): Promise<void> => {
  await modeChangerSupport.withChanger(async (runtime, root): Promise<void> => {
    const openFailure = runtimeOverrideSupport.overrideRuntime(runtime, { open: ioFailure });
    const changer = new DirectoryHandleModeChanger(openFailure, new ErrnoErrorNormalizer());
    await expect(changer.change(root, OWNER_ONLY_DIRECTORY_MODE)).rejects.toMatchObject({ code: 'io' });
    const chmodFailure = runtimeOverrideSupport.overrideRuntime(runtime, {
      chmod: ioFailure,
      open: deniedOpen,
    });
    const fallback = new DirectoryHandleModeChanger(chmodFailure, new ErrnoErrorNormalizer());
    await expect(fallback.change(root, OWNER_ONLY_DIRECTORY_MODE)).rejects.toMatchObject({ code: 'io' });
  });
});

it('maps fallback lstat failures through the error normalizer', async (): Promise<void> => {
  await modeChangerSupport.withChanger(async (runtime, root): Promise<void> => {
    const lstatFailure = runtimeOverrideSupport.overrideRuntime(runtime, {
      /**
       * Handles the lstat operation.
       */
      lstat: async (): Promise<never> => {
        await Promise.resolve();
        throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      },
      open: deniedOpen,
    });
    const missing = new DirectoryHandleModeChanger(lstatFailure, new ErrnoErrorNormalizer());
    await expect(missing.change(root, OWNER_ONLY_DIRECTORY_MODE)).rejects.toMatchObject({ code: 'not-found' });
  });
});
