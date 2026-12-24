import {
  EIGHT,
  NUMBER_302,
  ONE,
  PAGE_SIZE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { errorOf } from '../values.js';
import { execFile } from 'node:child_process';
import { harness } from './tool-fault-mapping-harness.js';
import { NUMBER_200 } from '../numbers.js';
import { OCTAL_100644 } from '../../src/core/numbers-base.js';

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
    ...timeFields(ONE),
    ...booleanFields(),
    birthtime: new Date(ZERO),
    birthtimeMs: ZERO,
    blksize: PAGE_SIZE,
    blocks: EIGHT,
    dev: ONE,
    gid: ONE,
    ino: TWO,
    isFile: (): boolean => true,
    mode: OCTAL_100644,
    nlink: ONE,
    rdev: ZERO,
    size: ONE,
    uid: ONE,
  };
};

/** Queues one successful response body from chunks. */
export const queueOk = function queueOk(chunks: readonly string[]): void {
  harness.queue(
    NUMBER_200,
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
    NUMBER_302,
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
