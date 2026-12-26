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
import type { FileHandle } from 'node:fs/promises';
import { fs } from './runtime.js';
import { constants as fsConstants } from 'node:fs';
import { mapLimit } from './parallel.js';
import { parseEnvFile } from './env-file-parse.js';
import type { Ro } from './readonly.js';

export {
  MAX_ENV_FILE_BYTES,
  readEnvFileBytes,
  type EnvFileReader,
};
export { parseEnvFile };
export interface EnvFileSource {
  readonly index: number;
  readonly path: string;
}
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
const loadEnvFileResult = async (source: EnvFileSource): Promise<EnvFileResult> => {
  const label: string = `commandEnvFiles[${String(source.index)}] ("${source.path}")`;
  try {
    return { entries: await loadEnvFile(source.path, label), ok: true };
  } catch (error: unknown) {
    return { error: error instanceof FsError ? error : fromErrno(error, 'access'), ok: false };
  }
};
export const loadEnvFiles = async (
  files: readonly EnvFileSource[],
  concurrency: number,
  signal?: Ro<AbortSignal>,
): Promise<Record<string, string>> => {
  const results: EnvFileResult[] = await mapLimit(
    [...files],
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
