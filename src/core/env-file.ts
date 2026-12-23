import {
  type EnvFileReader,
  MAX_ENV_FILE_BYTES,
  readEnvFileBytes,
  readEnvText,
} from './env-file-read.js';
import {
  errorMessage,
  fromErrno,
  FsError,
  isMissing,
} from './errors.js';
import type { DeepReadonly } from './readonly.js';
import type { FileHandle } from 'node:fs/promises';
import { fs } from './runtime.js';
import { constants as fsConstants } from 'node:fs';
import { mapLimit } from './parallel.js';
import { parseEnvFile } from './env-file-parse.js';
export {
  MAX_ENV_FILE_BYTES,
  readEnvFileBytes,
  type EnvFileReader,
};
export { parseEnvFile };

/** A configured env file with the original index in the `commandEnvFiles` array. */
export interface EnvFileSource {

  /** Zero-based position in the configured array, retained across deduplication. */
  readonly index: number;

  /** Absolute resolved path. */
  readonly path: string;
}

/**
 * Reads one configured env file.
 * The configured path is resolved first so a configuration symlink is trusted
 * at its real target, then the final component is opened no-follow and
 * non-blocking. A link swapped in after resolution fails instead of being
 * followed; a directory, FIFO, device, or socket is refused without blocking.
 * A parent directory swapped after resolution remains a TOCTOU gap on the
 * same order as the rest of the sandbox. The plugin reads this file itself,
 * outside the child sandbox, and adds no read rule for it to the procage
 * policy. This host-side read is not bounded by the command timeout and is not
 * cancelled by an abort.
 * @param file - Configured env-file path.
 * @param label - Source name for open and parse failures.
 * @returns The parsed environment entries.
 */
export const loadEnvFile = async function loadEnvFile(file: string, label: string): Promise<Record<string, string>> {
  const real: string = await fs.realpath(file).catch((error: unknown): never => {
    if (isMissing(error)) {
      throw new FsError(`${label}: env file not found.`, 'not-found');
    }
    throw new FsError(`${label}: cannot resolve env file: ${errorMessage(error)}`, 'access');
  });
  const handle: FileHandle = await fs
    .open(real, fsConstants.O_RDONLY + fsConstants.O_NOFOLLOW + fsConstants.O_NONBLOCK)
    .catch((error: unknown): never => {
      /*
       * The path resolved a moment ago, so this is a concurrent unlink/rename;
       * it cannot be produced deterministically.
       */
      if (isMissing(error)) {
        throw new FsError(`${label}: env file disappeared while opening.`, 'not-found');
      }
      throw new FsError(`${label}: cannot open env file: ${errorMessage(error)}`, 'access');
    });
  try {
    return parseEnvFile(await readEnvText(handle, label), label);
  } finally {
    await handle.close();
  }
};

type EnvFileResult
  = { readonly entries: Record<string, string>; readonly ok: true } | { readonly error: FsError; readonly ok: false };

/**
 * Loads one configured file, keeping a domain error for the ordered check.
 * @param source - Configured env-file source.
 * @returns The loaded entries or the mapped domain error.
 */
const loadEnvFileResult = async (source: EnvFileSource): Promise<EnvFileResult> => {
  const label: string = `commandEnvFiles[${String(source.index)}] ("${source.path}")`;
  try {
    return { entries: await loadEnvFile(source.path, label), ok: true };
  } catch (error: unknown) {
    return {
      error: error instanceof FsError ? error : fromErrno(error, 'access'),
      ok: false,
    };
  }
};

/**
 * Read configured env files in bounded parallel and merge them in configured
 * order: a later file overrides an earlier one. Results keep configured order,
 * so the first configured file's error is the one reported even when another
 * file failed first, and each label keeps the original option index. An abort
 * stops scheduling new reads.
 * @param files - Configured sources in merge order.
 * @param concurrency - Maximum simultaneous reads.
 * @param signal - Optional cancellation for pending reads.
 * @returns The merged entries, or the first configured error.
 */
export const loadEnvFiles = async (
  files: readonly EnvFileSource[],
  concurrency: number,
  signal?: DeepReadonly<AbortSignal>,
): Promise<Record<string, string>> => {
  const results: EnvFileResult[] = await mapLimit(
    files,
    concurrency,
    loadEnvFileResult,
    signal,
  );
  const merged: Map<string, string> = new Map<string, string>();
  for (const result of results) {
    if (!result.ok) {
      throw result.error;
    }
    const resultEntries: [string, string][] = Object.entries(result.entries);
    for (const [name, value] of resultEntries) {
      merged.set(name, value);
    }
  }
  return Object.fromEntries(merged);
};
