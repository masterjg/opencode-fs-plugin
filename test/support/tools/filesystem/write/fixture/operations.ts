import * as path from 'node:path';
import type { Ro } from '@/core/readonly/ro.js';
import type { Fixture as SandboxFixture } from '@support/sandbox/fixture.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import type { Stats } from 'node:fs';
import type { Fixture as WriteFixture } from '@support/tools/filesystem/write/fixture/fixture.js';

type BaseFixture = SandboxFixture;

/**
 * Creates the input operations.
 *
 * @param base The base argument.
 * @returns The resulting value.
 */
const makeInputOperations = (base: Ro<BaseFixture>): Pick<
  WriteFixture,
  'chmod' | 'link' | 'mkdir' | 'utimes' | 'write'
> => {
  /**
   * Handles the full operation.
   *
   * @param relative The relative input.
   * @returns The resulting value.
   */
  const full = (relative: string): string => path.join(base.root, relative);
  return {
    /**
     * Handles the chmod operation.
     *
     * @param relative The relative input.
     * @param mode The mode input.
     */
    chmod: async (relative: string, mode: number): Promise<void> => await base.runtime.fs.chmod(
      full(relative),
      mode,
    ),
    link: base.link,
    mkdir: sandboxSupport.makeMkdir(base.runtime, base.root),

    /**
     * Handles the utimes operation.
     *
     * @param relative The relative input.
     * @param atime The atime input.
     * @param mtime The mtime input.
     */
    utimes: async (relative: string, atime: Ro<Date>, mtime: Ro<Date>): Promise<void> => {
      await base.runtime.fs.utimes(
        full(relative),
        atime,
        mtime,
      );
    },
    write: base.write,
  };
};

/**
 * Creates the query operations.
 *
 * @param base The base input.
 * @returns The resulting value.
 */
const makeQueryOperations = (base: Ro<BaseFixture>): Pick<
  WriteFixture,
  'exists' | 'lstat' | 'read' | 'readlink' | 'stat'
> => {
  /**
   * Handles the full operation.
   *
   * @param relative The relative input.
   * @returns The resulting value.
   */
  const full = (relative: string): string => path.join(base.root, relative);
  return {
    /**
     * Handles the exists operation.
     *
     * @param relative The relative input.
     * @returns The resulting value.
     */
    exists: async (relative: string): Promise<boolean> => {
      try {
        await base.runtime.fs.lstat(full(relative));
        return true;
      } catch {
        return false;
      }
    },

    /**
     * Handles the lstat operation.
     *
     * @param relative The relative input.
     * @returns The resulting value.
     */
    lstat: async (relative: string): Promise<Stats> => await base.runtime.fs.lstat(full(relative)),

    /**
     * Reads the configured value.
     *
     * @param relative The relative input.
     * @returns The resulting value.
     */
    read: async (relative: string): Promise<string> => await base.runtime.fs.readFile(full(relative), 'utf8'),

    /**
     * Handles the readlink operation.
     *
     * @param relative The relative input.
     * @returns The resulting value.
     */
    readlink: async (relative: string): Promise<string> => await base.runtime.fs.readlink(full(relative)),

    /**
     * Handles the stat operation.
     *
     * @param relative The relative input.
     * @returns The resulting value.
     */
    stat: async (relative: string): Promise<Stats> => await base.runtime.fs.stat(full(relative)),
  };
};

/**
 * Shared fixture mutation and query operation builders.
 */
export const operations = {
  makeInputOperations,
  makeQueryOperations,
};
