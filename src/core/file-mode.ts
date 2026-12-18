import { bitwiseAnd, bitwiseComplement, bitwiseOr } from "./bitwise.js";
import { constants, type Stats } from "node:fs";
import { errnoCode, fromErrno, FsError } from "./errors.js";
import { fs, getRuntime } from "./runtime.js";
import { OCTAL_1000, OCTAL_777 } from "./numbers-base.js";
import type { FileHandle } from "node:fs/promises";
import { rethrow } from "./file-output.js";

/**
 * Change a directory mode by path after lstat confirms a real directory. Only
 * reached when the no-follow handle cannot be opened for reading; that narrow
 * fallback retains the final-component swap race.
 *
 * @param full -
 * @param mode -
 * @returns
 */
const chmodUnreadableDirectory = async function chmodUnreadableDirectory(full: string, mode: number): Promise<void> {
  try {
    const stats: Stats = await fs.lstat(full);
    if (!stats.isDirectory()) {
      throw new FsError(`Blocked directory mode: "${full}" is not a directory.`, "archive");
    }
    await fs.chmod(full, mode);
  } catch (error: unknown) {
    rethrow(error);
  }
};

/**
 * Change a directory mode through an O_DIRECTORY|O_NOFOLLOW handle. An
 * unreadable directory falls back to path chmod; ordinary readable directories
 * stay on the handle path.
 *
 * @param full -
 * @param mode -
 * @returns
 */
export const chmodDirectoryNoFollow = async function chmodDirectoryNoFollow(full: string, mode: number): Promise<void> {
  let handle: FileHandle | undefined;
  try {
    handle = await fs.open(
      full,
      constants.O_RDONLY + constants.O_DIRECTORY + constants.O_NOFOLLOW,
    );
    await handle.chmod(mode);
  } catch (error: unknown) {
    if (errnoCode(error) !== "EACCES") {throw fromErrno(error);}
    await chmodUnreadableDirectory(full, mode);
  } finally {
    await handle?.close();
  }
};

/** File bits safe to apply: strip suid/sgid/sticky, then respect umask.
 *
 * @param mode -
 * @param umask -
 * @returns
 */
export const safeMode = function safeMode(mode: number, umask: number = getRuntime().umask()): number {
  return bitwiseAnd(bitwiseAnd(mode, OCTAL_777), bitwiseComplement(umask, OCTAL_777));
};

/** Directory bits: strip suid/sgid, preserve sticky, then respect umask.
 *
 * @param mode -
 * @param umask -
 * @returns
 */
export const safeDirectoryMode = function safeDirectoryMode(mode: number, umask: number = getRuntime().umask()): number {
  return bitwiseOr(bitwiseAnd(mode, OCTAL_1000), safeMode(mode, umask));
};
