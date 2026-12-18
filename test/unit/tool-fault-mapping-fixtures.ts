import { magic0, magic0o100644, magic1, magic2, magic4096, magic8 } from "../magic-numbers.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { errorOf } from "../values.js";
import { execFile } from "node:child_process";

/**
 * Builds a lstat-like object with a missing birth time.
 *
 * @returns The fake stats record.
 */
export const birthStats = function birthStats(): Record<string, unknown> {
  return {
    atime: new Date(magic1),
    atimeMs: magic1,
    birthtime: new Date(magic0),
    birthtimeMs: magic0,
    blksize: magic4096,
    blocks: magic8,
    ctime: new Date(magic1),
    ctimeMs: magic1,
    dev: magic1,
    gid: magic1,
    ino: magic2,
    isBlockDevice: (): boolean => false,
    isCharacterDevice: (): boolean => false,
    isDirectory: (): boolean => false,
    isFIFO: (): boolean => false,
    isFile: (): boolean => true,
    isSocket: (): boolean => false,
    isSymbolicLink: (): boolean => false,
    mode: magic0o100644,
    mtime: new Date(magic1),
    mtimeMs: magic1,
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
    execFile("mkfifo", [target], (error: DeepReadonly<Error> | null): void => {
      if (error === null) {
        resolve();
        return;
      }
      reject(errorOf(error));
    });
  });
};
