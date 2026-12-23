import * as path from 'node:path';
import { type DeepReadonly, isBufferValue } from './readonly.js';
import { fromErrno, FsError } from './errors.js';
import { ONE, ZERO } from './numbers.js';
import type { ResolvedTarget, Sandbox } from './sandbox.js';
import { constants } from 'node:fs';
import type { FileHandle } from 'node:fs/promises';
import { fs } from './runtime.js';
import { NO_VALUE } from './absent.js';
import { syscall } from './fsutil.js';

/**
 * Resolve the path a following write actually reaches. Existing final
 * symlinks (including a dangling link's would-be target) are followed so the
 * permission gate sees the real destination, not only the link path.
 *
 * @param sandbox -
 * @param target -
 * @returns
 */
export const resolveOutputTarget = async (sandbox: DeepReadonly<Sandbox>, target: string): Promise<ResolvedTarget> =>
  await sandbox.resolveForWrite(target);

/**
 * Permission boundary for a file output is its containing directory.
 *
 * @param full -
 * @returns
 */
export const outputBoundary = (full: string): string => path.dirname(full);

/**
 * Open a file for a direct write without following a final symlink. The caller
 * resolves and gates the canonical target first; `O_NOFOLLOW` closes the gap
 * where the final component is swapped for a link after that check.
 *
 * @param full -
 * @param append -
 * @param mode -
 * @returns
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
 * Throws an interrupted FsError when the signal aborted.
 *
 * @param signal -
 */
export const throwIfAborted = (signal?: DeepReadonly<AbortSignal>): void => {
  if (signal?.aborted ?? false) {
    throw new FsError('Operation interrupted.', 'interrupted');
  }
};

/**
 * Write every byte of a buffer, retrying partial writes. A zero-progress write
 * is a hard I/O error, never a silent truncation.
 *
 * @param handle -
 * @param data -
 * @param position -
 * @param signal -
 * @returns
 */
const writeFullyStep = async (
  handle: DeepReadonly<FileHandle>,
  data: DeepReadonly<Buffer>,
  position: number | undefined,
  signal: DeepReadonly<AbortSignal> | undefined,
  offset: number,
): Promise<void> => {
  throwIfAborted(signal);
  if (offset >= data.length) {
    return;
  }
  const step: { bytesWritten: number } = await syscall(
    async (): Promise<{ bytesWritten: number }> =>
      await handle.write(
        data,
        offset,
        data.length - offset,
        typeof position === 'undefined' ? NO_VALUE : position + offset,
      ),
  );
  if (step.bytesWritten < ONE) {
    throw new FsError('Short write: no bytes written.', 'io');
  }
  const nextOffset: number = offset + step.bytesWritten;
  if (nextOffset < data.length) {
    await writeFullyStep(
      handle,
      data,
      position,
      signal,
      nextOffset,
    );
  }
};
export const writeFully = async (
  handle: DeepReadonly<FileHandle>,
  data: DeepReadonly<Buffer>,
  position?: number,
  signal?: DeepReadonly<AbortSignal>,
): Promise<void> => {
  await writeFullyStep(
    handle,
    data,
    position,
    signal,
    ZERO,
  );
};

/**
 * Rethrows a domain failure unchanged, mapping any other error to a stable code.
 *
 * @param error -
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

/**
 * Write a buffer or stream to an already-resolved output path.
 *
 * @param full -
 * @param data -
 * @param options -
 * @returns
 */
export const writeOutput = async (
  full: string,
  data: DeepReadonly<Buffer | AsyncIterable<Buffer>>,
  options: DeepReadonly<WriteOptions> = {},
): Promise<void> => {
  const {
    append,
    finalMode,
    mode,
    signal,
  } = options;
  throwIfAborted(signal);
  let handle: FileHandle | undefined;
  try {
    handle = await openOutput(
      full,
      append,
      mode,
    );
    if (isBufferValue(data)) {
      await writeFully(
        handle,
        data,
        NO_VALUE,
        signal,
      );
    } else {
      for await (const chunk of data) {
        await writeFully(
          handle,
          chunk,
          NO_VALUE,
          signal,
        );
      }
    }
    if (typeof finalMode !== 'undefined') {
      await handle.chmod(finalMode);
    }
  } catch (error: unknown) {
    rethrow(error);
  } finally {
    await handle?.close();
  }
};
