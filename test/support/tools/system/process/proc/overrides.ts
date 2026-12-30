import type { Config as ProcConfig } from '@support/tools/system/process/config.js';
import { readSupport as procReadSupport } from '@support/tools/system/process/proc/read-support.js';
import type { Seed as ProcSeed } from '@support/tools/system/process/seed.js';
import { statSupport as procStatSupport } from '@support/tools/system/process/proc/stat-support.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

interface ReadFileDependencies {
  readonly byPid: Ro<ReadonlyMap<number, ProcSeed>>;
  readonly config: Ro<ProcConfig>;
  readonly runtime: Ro<Runtime>;
}

/**
 * Creates the readdir.
 *
 * @param runtime The runtime input.
 * @param config The config input.
 * @param byPid The by pid input.
 * @returns The resulting value.
 */
const makeReaddir = function makeReaddir(
  runtime: Ro<Runtime>,
  config: Ro<ProcConfig>,
  byPid: Ro<ReadonlyMap<number, ProcSeed>>,
): (target: string) => Promise<string[]> {
  return async (target: string): Promise<string[]> => {
    if (target === '/proc') {
      return await Promise.resolve(procReadSupport.listProc(config, byPid));
    }
    return await runtime.fs.readdir(target);
  };
};

/**
 * Creates the read file.
 *
 * @param dependencies The correlated runtime services.
 * @returns The resulting value.
 */
const makeReadFile = (
  dependencies: Ro<ReadFileDependencies>,
): (target: string, encoding?: 'utf8') => Promise<string | Buffer> => async (
  target: string,
  encoding?: 'utf8',
): Promise<string | Buffer> => await procReadSupport.readProcFile(
  dependencies.runtime,
  dependencies.config,
  dependencies.byPid,
  target,
  encoding,
);

/**
 * Creates the overrides.
 *
 * @param runtime The runtime input.
 * @param config The config input.
 * @param byPid The by pid input.
 * @returns The resulting value.
 */
const makeOverrides = function makeOverrides(
  runtime: Ro<Runtime>,
  config: Ro<ProcConfig>,
  byPid: Ro<ReadonlyMap<number, ProcSeed>>,
): Readonly<Record<string, unknown>> {
  /**
   * Reads the file.
   *
   * @param target The target input.
   * @param encoding The encoding input.
   * @returns The resulting value.
   */
  const readFile = makeReadFile({
    byPid,
    config,
    runtime,
  });

  /**
   * Handles the stat operation.
   *
   * @param target The target input.
   * @returns The resulting value.
   */
  const stat = async (target: string): Promise<unknown> => {
    const pid: number | undefined = procStatSupport.parseProcPid(target);
    if (typeof pid === 'undefined') {
      return await runtime.fs.stat(target);
    }
    return await Promise.resolve(procStatSupport.statProc(byPid, pid));
  };
  return {
    readdir: makeReaddir(
      runtime,
      config,
      byPid,
    ),
    readFile,
    stat,
  };
};

/**
 * Shared synthetic /proc filesystem override builders.
 */
export const overrides = {
  makeOverrides,
};
