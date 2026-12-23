import {
  magic0,
  magic0o100644,
  magic1,
  magic2,
  magic4096,
  magic8,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { errorOf } from '../values.js';
import { execFile } from 'node:child_process';

/**
 * Builds a lstat-like object with a missing birth time.
 *
 * @returns The fake stats record.
 */
const falseFlag = (): boolean => false;

const timeFields = (time: number): Record<string, unknown> => ({
  atime: new Date(time),
  atimeMs: time,
  ctime: new Date(time),
  ctimeMs: time,
  mtime: new Date(time),
  mtimeMs: time,
});

const booleanFields = function booleanFields(): Record<string, unknown> {
  return Object.fromEntries(
    [
      'isBlockDevice',
      'isCharacterDevice',
      'isDirectory',
      'isFIFO',
      'isSocket',
      'isSymbolicLink',
    ].map(
      (name: string): [string, () => boolean] => [name, falseFlag],
    ),
  );
};

export const birthStats = function birthStats(): Record<string, unknown> {
  return {
    ...timeFields(magic1),
    ...booleanFields(),
    birthtime: new Date(magic0),
    birthtimeMs: magic0,
    blksize: magic4096,
    blocks: magic8,
    dev: magic1,
    gid: magic1,
    ino: magic2,
    isFile: (): boolean => true,
    mode: magic0o100644,
    nlink: magic1,
    rdev: magic0,
    size: magic1,
    uid: magic1,
  };
};

/**
 * Creates one fifo entry at a path.
 *
 * @param target - Fifo path.
 * @returns Resolves after mkfifo exits.
 */
export const makeFifo = async function makeFifo(target: string): Promise<void> {
  await new Promise<void>((resolve: () => void, reject: (reason?: unknown) => void): void => {
    execFile('mkfifo', [target], (error: DeepReadonly<Error> | null): void => {
      if (error === null) {
        resolve();
        return;
      }
      reject(errorOf(error));
    });
  });
};
