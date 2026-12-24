import * as path from 'node:path';
import { fromErrno, FsError } from './errors.js';
import type { ResolvedTarget, Sandbox } from './sandbox.js';
import {
  throwIfAborted,
  writeData,
  writeFully,
} from './file-write.js';
import { constants } from 'node:fs';
import type { FileHandle } from 'node:fs/promises';
import { fs } from './runtime.js';
import type { Ro } from './readonly.js';
import { syscall } from './fsutil.js';
export { throwIfAborted, writeFully };
export const resolveOutputTarget = async (
  sandbox: Ro<Sandbox>,
  target: string,
): Promise<ResolvedTarget> => await sandbox.resolveForWrite(target);
export const outputBoundary = (full: string): string => path.dirname(full);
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
export const rethrow = (error: unknown): never => {
  if (error instanceof FsError) {
    throw error;
  }
  throw fromErrno(error);
};
type WriteOptions = { readonly append?: boolean; readonly finalMode?: number }
  & { readonly mode?: number; readonly signal?: Ro<AbortSignal> };
const writeOpened = async function writeOpened(
  handle: Ro<FileHandle>,
  data: Ro<Buffer | AsyncIterable<Buffer>>,
  signal: Ro<AbortSignal> | undefined,
  finalMode: number | undefined,
): Promise<void> {
  await writeData(
    handle,
    data,
    signal,
  );
  if (typeof finalMode !== 'undefined') {
    await handle.chmod(finalMode);
  }
};
export const writeOutput = async (
  full: Extract<Exclude<Extract<string, unknown>, never>, unknown>,
  data: Ro<Buffer | AsyncIterable<Buffer>>,
  options: Ro<WriteOptions> = {},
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
