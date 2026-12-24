import * as path from 'node:path';
import {
  fromErrno,
  FsError,
  isMissing,
} from '../core/errors.js';
import { fs } from '../core/runtime.js';
import { mapLimit } from '../core/parallel.js';
import type { Stats } from 'node:fs';
import { ZERO } from '../core/numbers.js';
const isWithinRoot = (root: string, candidate: string): boolean => {
  if (candidate === root) {
    return true;
  }
  const relative: string = path.relative(root, candidate);
  return (
    relative.length > ZERO && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)
  );
};
const toFsError = (error: unknown): FsError => {
  if (error instanceof FsError) {
    return error;
  }
  return fromErrno(error, 'access');
};
export const envEntryString = (value: unknown, option: string): string => {
  if (typeof value !== 'string' || value.length === ZERO) {
    throw new FsError(`${option} entries must be non-empty strings.`, 'invalid');
  }
  if (value.includes('\0')) {
    throw new FsError(`${option} entries must not contain NUL bytes.`, 'invalid');
  }
  return value;
};
const assertCommandPathRoot = async (real: string, entry: string, root: string, projectRoot: string): Promise<void> => {
  const stats: Stats = await fs.stat(real);
  if (!stats.isDirectory()) {
    throw new FsError(`commandPaths entry is not a directory: "${entry}".`, 'not-directory');
  }
  if (real === root) {
    throw new FsError(`commandPaths must not be the filesystem root: "${entry}".`, 'invalid');
  }
  if (isWithinRoot(projectRoot, real)) {
    throw new FsError(`commandPaths must not be the project root or inside it: "${entry}".`, 'invalid');
  }
};
type CommandPathResult = { readonly ok: true; readonly real: string } | { readonly error: FsError; readonly ok: false };
export const optionEntries = (raw: unknown, message: string): readonly unknown[] => {
  if (typeof raw === 'undefined') {
    return [];
  }
  if (!Array.isArray(raw)) {
    throw new FsError(message, 'invalid');
  }
  return raw;
};
const resolveCommandEntry = async (entry: unknown, root: string, projectRoot: string): Promise<CommandPathResult> => {
  try {
    const candidate: string = envEntryString(entry, 'commandPaths');
    if (!path.isAbsolute(candidate)) {
      throw new FsError(`commandPaths entry must be an absolute directory path: "${candidate}".`, 'invalid');
    }
    const real: string = await fs.realpath(candidate).catch((error: unknown): never => {
      if (!isMissing(error)) {
        throw fromErrno(error, 'access');
      }
      throw new FsError(`commandPaths entry not found: "${candidate}".`, 'not-found');
    });
    await assertCommandPathRoot(
      real,
      candidate,
      root,
      projectRoot,
    );
    return { ok: true, real };
  } catch (error: unknown) {
    return { error: toFsError(error), ok: false };
  }
};
export const resolveCommandPaths = async (
  raw: unknown,
  projectRoot: string,
  concurrency: number,
): Promise<string[]> => {
  const entries: readonly unknown[] = optionEntries(raw, 'commandPaths must be an array of absolute directory paths.');
  const root: string = path.parse(projectRoot).root;
  const results: CommandPathResult[] = await mapLimit(
    entries,
    concurrency,
    async (entry: unknown): Promise<CommandPathResult> => await resolveCommandEntry(
      entry,
      root,
      projectRoot,
    ),
  );
  const resolved: Set<string> = new Set<string>();
  for (const result of results) {
    if (!result.ok) {
      throw (<{ readonly error: FsError }>result).error;
    }
    resolved.add(result.real);
  }
  return [...resolved];
};
