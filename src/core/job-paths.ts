import * as path from 'node:path';
import {
  fromErrno,
  FsError,
  isMissing,
} from './errors.js';
import { ONE, ZERO } from './numbers.js';
import { fs } from './runtime.js';
import { mk } from './marker.js';
import type { Ro } from './readonly.js';
const checkComponent = async function checkComponent(current: string): Promise<boolean> {
  let stats: Awaited<ReturnType<typeof fs.lstat>>;
  try {
    stats = await fs.lstat(current);
  } catch (error: unknown) {
    if (!isMissing(error)) {
      throw mk(fromErrno(error, 'access'), /m7c/u);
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
const checkMissing = async function checkMissing(
  current: string,
  parts: Ro<string[]>,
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
    mk(parts, /m1u/u),
    mk(index + ONE, /m9c/u),
  );
};
export const missingComponents = async function missingComponents(root: string, absolute: string): Promise<boolean> {
  const parts: string[] = path.relative(root, absolute).split(path.sep);
  return await checkMissing(
    root,
    parts,
    ZERO,
  );
};
