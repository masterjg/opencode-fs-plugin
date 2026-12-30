import { NO_VALUE } from '@/core/no-value.js';
import type { Config as ProcConfig } from '@support/tools/system/process/config.js';
import type { Seed as ProcSeed } from '@support/tools/system/process/seed.js';
import { statSupport as procStatSupport } from '@support/tools/system/process/proc/stat-support.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

const DEFAULT_PASSWD = 'root:x:0:0:root:/root:/bin/bash\nmarius:x:1000:1000::/home/marius:/bin/bash\n';

/**
 * Handles the passwd text operation.
 *
 * @param config The config input.
 * @returns The resulting value.
 */
const passwdText = function passwdText(config: Ro<ProcConfig>): string {
  if (config.failPasswd ?? false) {
    throw procStatSupport.missingError();
  }
  return config.passwd ?? DEFAULT_PASSWD;
};

/**
 * Reads the proc entry.
 *
 * @param byPid The by pid input.
 * @param target The target input.
 * @returns The resulting value.
 */
const readProcEntry = function readProcEntry(
  byPid: Ro<ReadonlyMap<number, ProcSeed>>,
  target: string,
): string | Buffer | undefined {
  const parsed: ReturnType<typeof procStatSupport.parseProcTarget> = procStatSupport.parseProcTarget(target);
  if (typeof parsed === 'undefined') {
    return NO_VALUE;
  }
  const seed: Ro<ProcSeed> | undefined = byPid.get(parsed.pid);
  if (typeof seed === 'undefined') {
    throw procStatSupport.missingError();
  }
  if (parsed.part === 'stat') {
    return procStatSupport.makeStatRow(seed.pid, seed);
  }
  if (typeof seed.cmdline === 'undefined') {
    throw procStatSupport.missingError();
  }
  return Buffer.from(seed.cmdline, 'utf8');
};

/**
 * Reads the proc file.
 *
 * @param runtime The runtime input.
 * @param config The config input.
 * @param byPid The by pid input.
 * @param target The target input.
 * @param encoding The encoding input.
 * @returns The resulting value.
 */
const readProcFile = async function readProcFile(
  runtime: Ro<Runtime>,
  config: Ro<ProcConfig>,
  byPid: Ro<ReadonlyMap<number, ProcSeed>>,
  target: string,
  encoding?: 'utf8',
): Promise<string | Buffer> {
  if (target === '/etc/passwd') {
    return await Promise.resolve(passwdText(config));
  }
  const entry: string | Buffer | undefined = readProcEntry(byPid, target);
  if (typeof entry !== 'undefined') {
    return entry;
  }
  return typeof encoding === 'undefined'
    ? await runtime.fs.readFile(target)
    : await runtime.fs.readFile(target, encoding);
};

/**
 * Handles the list proc operation.
 *
 * @param config The config input.
 * @param byPid The by pid input.
 * @returns The resulting value.
 */
const listProc = function listProc(
  config: Ro<ProcConfig>,
  byPid: Ro<ReadonlyMap<number, ProcSeed>>,
): string[] {
  return [...config.entries ?? [...byPid.keys()].map(String)];
};

/**
 * Shared synthetic /proc file reading helpers.
 */
export const readSupport = {
  listProc,
  readProcFile,
};
