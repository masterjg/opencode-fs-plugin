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

/**
 * Containment predicate for canonical absolute paths. `path.relative` handles
 * the filesystem root correctly: for root `/`, relative("/", "/usr") is "usr",
 * while a naive `startsWith(root + path.sep)` becomes `startsWith("//")` and
 * reports a false negative.
 *
 * @param root -
 * @param candidate -
 * @returns
 */
const isWithinRoot = (root: string, candidate: string): boolean => {
  if (candidate === root) {
    return true;
  }
  const relative: string = path.relative(root, candidate);
  return (
    relative.length > ZERO && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)
  );
};

/**
 * Keeps a domain error as-is and maps anything else to the access code.
 *
 * @param error -
 * @returns
 */
const toFsError = (error: unknown): FsError => {
  if (error instanceof FsError) {
    return error;
  }
  return fromErrno(error, 'access');
};

/**
 * Rejects entries that are not non-empty strings without NUL bytes. The
 * option name is part of the message, so diagnostics still name the option.
 *
 * @param value -
 * @param option -
 * @returns
 */
export const envEntryString = (value: unknown, option: string): string => {
  if (typeof value !== 'string' || value.length === ZERO) {
    throw new FsError(`${option} entries must be non-empty strings.`, 'invalid');
  }
  if (value.includes('\0')) {
    throw new FsError(`${option} entries must not contain NUL bytes.`, 'invalid');
  }
  return value;
};

/**
 * Rejects a root that is not a directory, is `/`, or is inside the project.
 *
 * @param real -
 * @param entry -
 * @param root -
 * @param projectRoot -
 * @returns Nothing.
 */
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

/**
 * Validates one array-valued plugin option and returns its entries in order.
 *
 * @param raw -
 * @param message -
 * @returns
 */
export const optionEntries = (raw: unknown, message: string): readonly unknown[] => {
  if (typeof raw === 'undefined') {
    return [];
  }
  if (!Array.isArray(raw)) {
    throw new FsError(message, 'invalid');
  }
  return raw;
};

/**
 * Resolves one configured command path entry.
 *
 * @param entry - Raw configured entry.
 * @param root - Filesystem root.
 * @param projectRoot - Project root.
 * @returns The resolved result or its error.
 */
const resolveCommandEntry = async (
  entry: unknown,
  root: string,
  projectRoot: string,
): Promise<CommandPathResult> => {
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

/**
 * Validates `commandPaths` into canonical, deduplicated directory roots.
 *
 * @param raw -
 * @param projectRoot -
 * @param concurrency -
 * @returns
 */
export const resolveCommandPaths = async (
  raw: unknown,
  projectRoot: string,
  concurrency: number,
): Promise<string[]> => {
  const entries: readonly unknown[] = optionEntries(raw, 'commandPaths must be an array of absolute directory paths.');
  const root: string = path.parse(projectRoot).root;

  // Resolve in parallel but report the first configured error deterministically.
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
