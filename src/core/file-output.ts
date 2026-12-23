import * as path from 'node:path';
import { fromErrno, FsError } from './errors.js';
import type { ResolvedTarget, Sandbox } from './sandbox.js';
import {
  throwIfAborted,
  writeData,
  writeFully,
} from './file-write.js';
import { constants } from 'node:fs';
import type { DeepReadonly } from './readonly.js';
import type { FileHandle } from 'node:fs/promises';
import { fs } from './runtime.js';
import { syscall } from './fsutil.js';
export { throwIfAborted, writeFully };

/**
 * Resolve the path a following write actually reaches. Existing final
 * symlinks (including a dangling link's would-be target) are followed so the
 * permission gate sees the real destination, not only the link path.
 *
 * @param sandbox - Sandbox used to resolve the path.
 * @param target - Requested output path.
 * @returns The resolved output target.
 */
export const resolveOutputTarget = async (
  sandbox: DeepReadonly<Sandbox>,
  target: string,
): Promise<ResolvedTarget> => await sandbox.resolveForWrite(target);

/**
 * Permission boundary for a file output is its containing directory.
 *
 * @param full - Resolved output path.
 * @returns The parent directory.
 */
export const outputBoundary = (full: string): string => path.dirname(full);

/**
 * Open a file for a direct write without following a final symlink. The caller
 * resolves and gates the canonical target first; `O_NOFOLLOW` closes the gap
 * where the final component is swapped for a link after that check.
 *
 * @param full - Resolved output path.
 * @param append - Whether to append instead of truncate.
 * @param mode - Creation mode for a new file.
 * @returns The opened file handle.
 */
export const openOutput = async (full: string, append?: boolean, mode?: number): Promise<FileHandle> => {
  const flags: number
    = constants.O_WRONLY
      + constants.O_CREAT
      + constants.O_NOFOLLOW
      + (append ?? false ? constants.O_APPEND : constants.O_TRUNC);
  return await syscall(async (): Promise<FileHandle> => await fs.open(
    full,
    flags,
    mode,
  ));
};

/**
 * Rethrows a domain failure unchanged, mapping any other error to a stable code.
 *
 * @param error - Caught value.
 * @throws The mapped domain error.
 */
export const rethrow = (error: unknown): never => {
  if (error instanceof FsError) {
    throw error;
  }
  throw fromErrno(error);
};

interface WriteOptions {
  readonly append?: boolean;
  readonly finalMode?: number;
  readonly mode?: number;
  readonly signal?: DeepReadonly<AbortSignal>;
}

const writeOpened = async (
  handle: DeepReadonly<FileHandle>,
  data: DeepReadonly<Buffer | AsyncIterable<Buffer>>,
  signal: DeepReadonly<AbortSignal> | undefined,
  finalMode: number | undefined,
): Promise<void> => {
  await writeData(
    handle,
    data,
    signal,
  );
  if (typeof finalMode !== 'undefined') {
    await handle.chmod(finalMode);
  }
};

/**
 * Write a buffer or stream to an already-resolved output path.
 *
 * @param full - Resolved output path.
 * @param data - Buffer or async stream to write.
 * @param options - Write flags and metadata mode.
 */
export const writeOutput = async (
  full: string,
  data: DeepReadonly<Buffer | AsyncIterable<Buffer>>,
  options: DeepReadonly<WriteOptions> = {},
): Promise<void> => {
  throwIfAborted(options.signal);
  let handle: FileHandle | undefined;
  try {
    handle = await openOutput(
      full,
      options.append,
      options.mode,
    );
    await writeOpened(
      handle,
      data,
      options.signal,
      options.finalMode,
    );
  } catch (error: unknown) {
    rethrow(error);
  } finally {
    await handle?.close();
  }
};
