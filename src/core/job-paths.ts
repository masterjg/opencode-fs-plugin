import * as path from 'node:path';
import {
  fromErrno,
  FsError,
  isMissing,
} from './errors.js';
import { ONE, ZERO } from './numbers.js';
import type { DeepReadonly } from './readonly.js';
import { fs } from './runtime.js';

/**
 * Rejects a job directory component that is a symlink or not a directory.
 * @param current - Path component to check.
 * @returns True when the component does not exist yet.
 */
const checkComponent = async function checkComponent(current: string): Promise<boolean> {
  let stats: Awaited<ReturnType<typeof fs.lstat>>;
  try {
    stats = await fs.lstat(current);
  } catch (error: unknown) {
    if (!isMissing(error)) {
      throw fromErrno(error, 'access');
    }
    return true;
  }
  if (stats.isSymbolicLink()) {
    throw new FsError(`job directory must not contain a symbolic link: ${current}`, 'invalid');
  }
  if (!stats.isDirectory()) {
    throw new FsError(`job directory component is not a directory: ${current}`, 'not-directory');
  }
  return false;
};

/**
 * Checks each remaining path component until one is missing or invalid.
 * @param current - Current parent path.
 * @param parts - Remaining components.
 * @param index - Component index.
 * @returns True when any component is missing.
 */
const checkMissing = async function checkMissing(
  current: string,
  parts: DeepReadonly<string[]>,
  index: number,
): Promise<boolean> {
  const part: string | undefined = parts[index];
  if (typeof part === 'undefined') {
    return false;
  }
  const next: string = path.join(current, part);
  if (await checkComponent(next)) {
    return true;
  }
  return await checkMissing(
    next,
    parts,
    index + ONE,
  );
};

/**
 * Reports whether any component below the root is missing.
 * @param root - Filesystem root.
 * @param absolute - Absolute directory path.
 * @returns True when a component is missing.
 */
export const missingComponents = async function missingComponents(root: string, absolute: string): Promise<boolean> {
  const parts: string[] = path.relative(root, absolute).split(path.sep);
  return await checkMissing(
    root,
    parts,
    ZERO,
  );
};
