import type { DeepReadonly } from '../../src/core/readonly.js';
import { errorOf } from '../values.js';
import { execFile } from 'node:child_process';
import { harness } from './tool-fault-mapping-harness.js';
import { mv } from '../magic-numbers.js';

/** Builds a lstat-like object with a missing birth time. */
const falseFlag = (): boolean => false;

const timeFields = (time: number): Record<string, unknown> => ({
  ...{ atime: new Date(time), atimeMs: time },
  ...{ ctime: new Date(time), ctimeMs: time },
  ...{ mtime: new Date(time), mtimeMs: time },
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
    ...timeFields(mv('magic1')),
    ...booleanFields(),
    birthtime: new Date(mv('magic0')),
    birthtimeMs: mv('magic0'),
    blksize: mv('magic4096'),
    blocks: mv('magic8'),
    dev: mv('magic1'),
    gid: mv('magic1'),
    ino: mv('magic2'),
    isFile: (): boolean => true,
    mode: mv('magic0o100644'),
    nlink: mv('magic1'),
    rdev: mv('magic0'),
    size: mv('magic1'),
    uid: mv('magic1'),
  };
};

/** Queues one successful response body from chunks. */
export const queueOk = function queueOk(chunks: readonly string[]): void {
  harness.queue(
    mv('magic200'),
    new Headers(),
    harness.body(chunks.map((chunk: string): Buffer => Buffer.from(chunk))),
  );
};

/** Queues one redirect response whose body cancels. */
export const queueCancelRedirect = function queueCancelRedirect(
  next: string,
  chunk: string,
): void {
  harness.queue(
    mv('magic302'),
    new Headers({ location: next }),
    harness.cancelBody([Buffer.from(chunk)]),
  );
};

/** Creates one fifo entry at a path. */
export const makeFifo = async (target: string): Promise<void> => {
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
