import { type DeepReadonly, isBufferValue } from './readonly.js';
import { ONE, ZERO } from './numbers.js';
import type { FileHandle } from 'node:fs/promises';
import { FsError } from './errors.js';
import { NO_VALUE } from './absent.js';
import { syscall } from './fsutil.js';

/**
 * Throws an interrupted FsError when the signal aborted.
 * @param signal - Optional cancellation signal.
 */
export const throwIfAborted = (signal?: DeepReadonly<AbortSignal>): void => {
  if (signal?.aborted ?? false) {
    throw new FsError('Operation interrupted.', 'interrupted');
  }
};

/**
 * Writes one chunk, rejecting a zero-progress write.
 * @param handle - Open file handle.
 * @param data - Buffer being written.
 * @param position - Explicit file position, or undefined for the handle position.
 * @param offset - Offset within the buffer.
 * @returns Number of bytes written.
 */
const writeChunk = async (
  handle: DeepReadonly<FileHandle>,
  data: DeepReadonly<Buffer>,
  position: number | undefined,
  offset: number,
): Promise<number> => {
  const step: { bytesWritten: number } = await syscall(
    async (): Promise<{ bytesWritten: number }> => await handle.write(
      data,
      offset,
      data.length - offset,
      typeof position === 'undefined' ? NO_VALUE : position + offset,
    ),
  );
  if (step.bytesWritten < ONE) {
    throw new FsError('Short write: no bytes written.', 'io');
  }
  return step.bytesWritten;
};

/**
 * Writes one buffer step, retrying partial writes.
 * @param handle - Open file handle.
 * @param data - Buffer to write fully.
 * @param position - Explicit file position, or undefined.
 * @param signal - Optional cancellation signal.
 * @param offset - Offset within the buffer.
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
  const written: number = await writeChunk(
    handle,
    data,
    position,
    offset,
  );
  const nextOffset: number = offset + written;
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

/**
 * Writes every byte of a buffer to an open handle, retrying partial writes.
 * @param handle - Open file handle.
 * @param data - Buffer to write fully.
 * @param position - Explicit file position, or undefined.
 * @param signal - Optional cancellation signal.
 */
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
 * Writes a buffer or async stream to an open output handle.
 * @param handle - Open file handle.
 * @param data - Buffer or async stream to write.
 * @param signal - Optional cancellation signal.
 */
export const writeData = async (
  handle: DeepReadonly<FileHandle>,
  data: DeepReadonly<Buffer | AsyncIterable<Buffer>>,
  signal?: DeepReadonly<AbortSignal>,
): Promise<void> => {
  if (isBufferValue(data)) {
    await writeFully(
      handle,
      data,
      NO_VALUE,
      signal,
    );
    return;
  }
  for await (const chunk of data) {
    await writeFully(
      handle,
      chunk,
      NO_VALUE,
      signal,
    );
  }
};
