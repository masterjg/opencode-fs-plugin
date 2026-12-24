import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { DeepReadonly } from '../../src/core/readonly.js';
import type { FileHandle } from 'node:fs/promises';
import { mv } from '../magic-numbers.js';

/** A proxied file handle and its close callback. */
export interface ProxiedHandle {
  readonly close: () => Promise<void>;
  readonly handle: FileHandle;
}

/** Stores one slice of a buffer. */
export type WriteCallback = (
  ...parts: readonly [
    data: DeepReadonly<Buffer>,
    offset: number,
    length: number,
    position: number,
  ]
) => Promise<unknown>;

export interface PartialWriter {
  readonly target: Buffer;
  readonly write: WriteCallback;
}

/** Wraps a real file handle with a custom write method. */
export const writeHandleProxy = async (
  root: string,
  write: WriteCallback,
): Promise<ProxiedHandle> => {
  const targetPath: string = path.join(root, 'handle-target');
  const real: FileHandle = await fs.open(targetPath, 'w+');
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

/** Builds a write callback that stores at most two bytes per call. */
export const partialWriter = function partialWriter(): PartialWriter {
  const target: Buffer = Buffer.alloc(mv('magic6'));
  const write: WriteCallback = async (data, offset, length, position) => {
    const pending: Promise<void> = Promise.resolve();
    await pending;
    const bytesWritten: number = length < mv('magic2') ? length : mv('magic2');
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

/** Builds a write callback that reports zero progress. */
export const stuckWriter = async function stuckWriter(): Promise<{ buffer: Buffer; bytesWritten: number }> {
  await Promise.resolve();
  return { buffer: Buffer.alloc(mv('magic0')), bytesWritten: mv('magic0') };
};

/** Builds a write callback that fails. */
export const failingWriter = async function failingWriter(): Promise<never> {
  await Promise.resolve();
  throw new Error('write failed');
};
