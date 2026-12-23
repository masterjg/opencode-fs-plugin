import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  magic0,
  magic2,
  magic6,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import type { FileHandle } from 'node:fs/promises';

/** A proxied file handle and its close callback. */
export interface ProxiedHandle {
  readonly close: () => Promise<void>;
  readonly handle: FileHandle;
}

export type WriteCallback = (
  data: DeepReadonly<Buffer>,
  offset: number,
  length: number,
  position: number,
) => Promise<unknown>;

export interface PartialWriter {
  readonly target: Buffer;
  readonly write: WriteCallback;
}

/**
 * Wraps a real file handle with a custom write method.
 *
 * @param root - Sandbox root for the backing file.
 * @param write - Replacement write implementation.
 * @returns The proxied handle and close callback.
 */
export const writeHandleProxy = async function writeHandleProxy(
  root: string,
  write: WriteCallback,
): Promise<ProxiedHandle> {
  const real: FileHandle = await fs.open(path.join(root, 'handle-target'), 'w+');
  const handle: FileHandle = new Proxy(real, {
    get: (target: DeepReadonly<FileHandle>, property: string | symbol): unknown => {
      if (property === 'write') {
        return write;
      }
      return Reflect.get(target, property);
    },
  });
  return {
    close: async (): Promise<void> => {
      await real.close();
    },
    handle,
  };
};

/**
 * Builds a write callback that stores at most two bytes per call.
 *
 * @returns The target buffer and partial write callback.
 */
export const partialWriter = function partialWriter(): PartialWriter {
  const target: Buffer = Buffer.alloc(magic6);
  const write = async (
    data: DeepReadonly<Buffer>,
    offset: number,
    length: number,
    position: number,
  ): Promise<{ buffer: Buffer; bytesWritten: number }> => {
    await Promise.resolve();
    const bytesWritten: number = Math.min(magic2, length);
    data.copy(
      target,
      position,
      offset,
      offset + bytesWritten,
    );
    return { buffer: data, bytesWritten };
  };
  return { target, write };
};

/**
 * Builds a write callback that reports zero progress.
 *
 * @returns The stuck write callback.
 */
export const stuckWriter = async function stuckWriter(): Promise<{ buffer: Buffer; bytesWritten: number }> {
  await Promise.resolve();
  return { buffer: Buffer.alloc(magic0), bytesWritten: magic0 };
};

/**
 * Builds a write callback that fails.
 *
 * @returns The failing write callback.
 */
export const failingWriter = async function failingWriter(): Promise<never> {
  await Promise.resolve();
  throw new Error('write failed');
};
