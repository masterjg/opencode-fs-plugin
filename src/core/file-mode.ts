import {
  bitwiseAnd,
  bitwiseComplement,
  bitwiseOr,
} from './bitwise.js';
import { constants, type Stats } from 'node:fs';
import {
  errnoCode,
  fromErrno,
  FsError,
} from './errors.js';
import { fs, getRuntime } from './runtime.js';
import { OCTAL_1000, OCTAL_777 } from './numbers-base.js';
import type { FileHandle } from 'node:fs/promises';
import { rethrow } from './file-output.js';

/**
 * Change a directory mode by path after lstat confirms a real directory.
 * Only reached when the no-follow handle cannot be opened for reading; that
 * narrow fallback retains the final-component swap race.
 * @param full - Absolute directory path.
 * @param mode - Requested mode.
 */
const chmodUnreadableDirectory = async (full: string, mode: number): Promise<void> => {
  try {
    const stats: Stats = await fs.lstat(full);
    if (!stats.isDirectory()) {
      throw new FsError(`Blocked directory mode: "${full}" is not a directory.`, 'archive');
    }
    await fs.chmod(full, mode);
  } catch (error: unknown) {
    rethrow(error);
  }
};

/**
 * Change a directory mode through an O_DIRECTORY|O_NOFOLLOW handle.
 * An unreadable directory falls back to path chmod; ordinary readable
 * directories stay on the handle path.
 * @param full - Absolute directory path.
 * @param mode - Requested mode.
 * @returns Resolves when the mode is applied.
 */
export const chmodDirectoryNoFollow = async (full: string, mode: number): Promise<void> => {
  let handle: FileHandle | undefined;
  try {
    handle = await fs.open(full, constants.O_RDONLY + constants.O_DIRECTORY + constants.O_NOFOLLOW);
    await handle.chmod(mode);
  } catch (error: unknown) {
    if (errnoCode(error) !== 'EACCES') {
      throw fromErrno(error);
    }
    await chmodUnreadableDirectory(full, mode);
  } finally {
    await handle?.close();
  }
};

/**
 * Applies a keep mask and umask to mode bits.
 * @param mode - Requested mode.
 * @param keep - Bits allowed to survive.
 * @param umask - Process umask.
 * @returns The masked mode.
 */
const maskMode = (mode: number, keep: number, umask: number): number => {
  const filtered: number = bitwiseAnd(mode, keep);
  return bitwiseAnd(filtered, bitwiseComplement(umask, keep));
};

/**
 * File bits safe to apply: strip suid/sgid/sticky, then respect umask.
 * @param mode - Requested mode.
 * @param umask - Process umask.
 * @returns The safe mode.
 */
export const safeMode = (mode: number, umask: number = getRuntime().umask()): number => maskMode(
  mode,
  OCTAL_777,
  umask,
);

/**
 * Directory bits: strip suid/sgid, preserve sticky, then respect umask.
 * @param mode - Requested mode.
 * @param umask - Process umask.
 * @returns The safe directory mode.
 */
export const safeDirectoryMode = (mode: number, umask: number = getRuntime().umask()): number => {
  const sticky: number = bitwiseAnd(mode, OCTAL_1000);
  return bitwiseOr(sticky, safeMode(mode, umask));
};
