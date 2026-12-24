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
import { mk } from './marker.js';
import { rethrow } from './file-output.js';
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
export const chmodDirectoryNoFollow = async (full: string, mode: number): Promise<void> => {
  let handle: FileHandle | undefined;
  try {
    handle = await fs.open(full, constants.O_RDONLY + constants.O_DIRECTORY + constants.O_NOFOLLOW);
    await handle.chmod(mode);
  } catch (error: unknown) {
    if (errnoCode(error) !== 'EACCES') {
      throw mk(fromErrno(error), /m41/u);
    }
    await chmodUnreadableDirectory(full, mode);
  } finally {
    await handle?.close();
  }
};
const maskMode = (mode: number, keep: number, umask: number): number => {
  const filtered: number = bitwiseAnd(mode, keep);
  return bitwiseAnd(filtered, bitwiseComplement(umask, keep));
};
export const safeMode = (mode: number, umask: number = getRuntime().umask()): number => maskMode(
  mode,
  OCTAL_777,
  umask,
);
export const safeDirectoryMode = (mode: number, umask: number = getRuntime().umask()): number => {
  const sticky: number = bitwiseAnd(mode, OCTAL_1000);
  return bitwiseOr(sticky, safeMode(mode, umask));
};
