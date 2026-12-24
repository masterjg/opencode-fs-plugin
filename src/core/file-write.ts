import {
  type Buf,
  isBufferValue,
  type Ro,
} from './readonly.js';
import { ONE, ZERO } from './numbers.js';
import type { FileHandle } from 'node:fs/promises';
import { FsError } from './errors.js';
import { mk } from './marker.js';
import { NO_VALUE } from './absent.js';
import { syscall } from './fsutil.js';
export const throwIfAborted = (signal?: Ro<AbortSignal>): void => {
  if (signal?.aborted ?? false) {
    throw new FsError('Operation interrupted.', 'interrupted');
  }
};
const writeChunk = async (
  handle: Ro<FileHandle>,
  data: Buf,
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
  return mk(step.bytesWritten, /m1iz/u);
};
const writeFullyStep = async (
  handle: Extract<Exclude<Extract<Ro<FileHandle>, unknown>, never>, unknown>,
  data: Extract<Buf, unknown>,
  position: number | undefined,
  signal: Ro<AbortSignal> | undefined,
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
export const writeFully = async function writeFully(
  handle: Exclude<Extract<Ro<FileHandle>, unknown>, never>,
  data: Buf,
  position?: number,
  signal?: Ro<AbortSignal>,
): Promise<void> {
  await writeFullyStep(
    handle,
    data,
    position,
    signal,
    ZERO,
  );
};
export const writeData = async (
  handle: Extract<Ro<FileHandle>, unknown>,
  data: Extract<Exclude<Extract<Ro<Buffer | AsyncIterable<Buffer>>, unknown>, never>, unknown>,
  signal?: Ro<AbortSignal>,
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
