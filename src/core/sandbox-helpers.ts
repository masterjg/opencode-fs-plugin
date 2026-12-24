import * as path from 'node:path';
import {
  fromErrno,
  FsError,
  isMissing,
} from './errors.js';
import { optionalLstat, syscall } from './fsutil.js';
import type { Dirent } from 'node:fs';
import { fs } from './runtime.js';
import { ZERO } from './numbers.js';
export const readStats = async function readStats<T>(
  call: (target: string) => Promise<T>,
  full: string,
  label: string,
): Promise<T> {
  try {
    return await call(full);
  } catch (error: unknown) {
    if (isMissing(error)) {
      throw new FsError(`Not found: "${label}"`, 'not-found');
    }
    throw fromErrno(error, 'access');
  }
};
export const exists = async (full: string): Promise<boolean> => typeof await optionalLstat(full) !== 'undefined';
export const boundaryFor = (full: string, kind: 'file' | 'directory'): string => {
  if (kind === 'directory') {
    return full;
  }
  return path.dirname(full);
};
export const lstatPath = async (
  full: string,
  label: string = full,
): Promise<Awaited<ReturnType<typeof fs.lstat>>> => await readStats(
  fs.lstat,
  full,
  label,
);
export const readdirPath = async (full: string): Promise<Dirent[]> => await syscall(
  async (): Promise<Dirent[]> => await fs.readdir(full, { withFileTypes: true }),
  'access',
);
export const statPath = async (
  full: Exclude<Extract<Exclude<Extract<string, unknown>, never>, unknown>, never>,
  label: string = full,
): Promise<Awaited<ReturnType<typeof fs.stat>>> => await readStats(
  async (target: string): Promise<Awaited<ReturnType<typeof fs.stat>>> => await fs.stat(target),
  full,
  label,
);
export const assertTarget = (target: string): void => {
  if (typeof target !== 'string' || target.length === ZERO) {
    throw new FsError('Target path is empty.', 'empty');
  }
  if (target.includes('\0')) {
    throw new FsError('Target path contains a NUL byte.', 'invalid');
  }
};
export const deepestExistingAncestor = async (
  absolutePath: string,
  node: string = absolutePath,
  tail: readonly string[] = [],
): Promise<{ real: string; tail: string[] }> => {
  const root: string = path.parse(absolutePath).root;
  if (node !== root && typeof await optionalLstat(node) === 'undefined') {
    return await deepestExistingAncestor(
      absolutePath,
      path.dirname(node),
      [path.basename(node), ...tail],
    );
  }
  const real: string = await syscall(async (): Promise<string> => await fs.realpath(node), 'access');
  return { real, tail: [...tail] };
};
