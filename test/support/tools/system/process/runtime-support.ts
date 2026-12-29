import { NO_VALUE } from '@/core/no-value.js';
import type { Config as ProcConfig } from '@support/tools/system/process/config.js';
import type { Seed as ProcSeed } from '@support/tools/system/process/seed.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

const DEFAULT_PASSWD = 'root:x:0:0:root:/root:/bin/bash\nmarius:x:1000:1000::/home/marius:/bin/bash\n';

const DEFAULT_PPID = 1;

const DEFAULT_RSS_PAGES = 256;

const DEFAULT_START_TIME = 12345;

const DEFAULT_THREADS = 4;

const DEFAULT_UID = 1000;

const PPID_INDEX = 1;

const PROC_MARKER_INDEX = 1;

const PROC_PART_INDEX = 3;

const PROC_PID_INDEX = 2;

const PROC_PID_TARGET_PARTS = 3;

const PROC_TARGET_PARTS = 4;

const RSS_INDEX = 21;

const START_TIME_INDEX = 19;

const STATE_INDEX = 0;

const THREADS_INDEX = 17;

const DEFAULT_TAIL = 'S 1 1 1 0 -1 4194560 0 0 0 0 0 0 0 0 20 0 4 0 12345 100000 256';

interface ProcTarget {
  readonly part: string;
  readonly pid: number;
}

const missingError = (): Error => Object.assign(new Error('missing'), { code: 'ENOENT' });

const makeStatRow = function makeStatRow(pid: number, seed: Ro<ProcSeed>): string {
  const fields: string[] = DEFAULT_TAIL.split(' ');
  fields[STATE_INDEX] = seed.state ?? 'S';
  fields[PPID_INDEX] = String(seed.ppid ?? DEFAULT_PPID);
  fields[THREADS_INDEX] = String(seed.threads ?? DEFAULT_THREADS);
  fields[START_TIME_INDEX] = String(seed.startTime ?? DEFAULT_START_TIME);
  fields[RSS_INDEX] = String(seed.rssPages ?? DEFAULT_RSS_PAGES);
  return `${String(pid)} (${seed.comm}) ${fields.join(' ')}`;
};

const parseProcTarget = function parseProcTarget(target: string): ProcTarget | undefined {
  const parts: string[] = target.split('/');
  if (parts.length !== PROC_TARGET_PARTS || parts[PROC_MARKER_INDEX] !== 'proc') {
    return NO_VALUE;
  }
  const pid: number = Number(parts[PROC_PID_INDEX]);
  if (!Number.isInteger(pid)) {
    return NO_VALUE;
  }
  return {
    part: parts[PROC_PART_INDEX] ?? '',
    pid,
  };
};

const passwdText = function passwdText(config: Ro<ProcConfig>): string {
  if (config.failPasswd ?? false) {
    throw missingError();
  }
  return config.passwd ?? DEFAULT_PASSWD;
};

const readProcEntry = function readProcEntry(
  byPid: Ro<ReadonlyMap<number, ProcSeed>>,
  target: string,
): string | Buffer | undefined {
  const parsed: ProcTarget | undefined = parseProcTarget(target);
  if (typeof parsed === 'undefined') {
    return NO_VALUE;
  }
  const seed: Ro<ProcSeed> | undefined = byPid.get(parsed.pid);
  if (typeof seed === 'undefined') {
    throw missingError();
  }
  if (parsed.part === 'stat') {
    return makeStatRow(seed.pid, seed);
  }
  if (typeof seed.cmdline === 'undefined') {
    throw missingError();
  }
  return Buffer.from(seed.cmdline, 'utf8');
};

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

const listProc = function listProc(
  config: Ro<ProcConfig>,
  byPid: Ro<ReadonlyMap<number, ProcSeed>>,
): string[] {
  return [...config.entries ?? [...byPid.keys()].map(String)];
};

const parseProcPid = function parseProcPid(target: string): number | undefined {
  const parts: string[] = target.split('/');
  if (parts.length !== PROC_PID_TARGET_PARTS || parts[PROC_MARKER_INDEX] !== 'proc') {
    return NO_VALUE;
  }
  const pid: number = Number(parts[PROC_PID_INDEX]);
  return Number.isInteger(pid) ? pid : NO_VALUE;
};

const statProc = function statProc(
  byPid: Ro<ReadonlyMap<number, ProcSeed>>,
  pid: number,
): { readonly uid: number } {
  const seed: Ro<ProcSeed> | undefined = byPid.get(pid);
  if (typeof seed === 'undefined' || (seed.noStats ?? false)) {
    throw missingError();
  }
  return { uid: seed.uid ?? DEFAULT_UID };
};

const makeReaddir = function makeReaddir(
  runtime: Ro<Runtime>,
  config: Ro<ProcConfig>,
  byPid: Ro<ReadonlyMap<number, ProcSeed>>,
): (target: string) => Promise<string[]> {
  return async (target: string): Promise<string[]> => {
    if (target === '/proc') {
      return await Promise.resolve(listProc(config, byPid));
    }
    return await runtime.fs.readdir(target);
  };
};

const makeOverrides = function makeOverrides(
  runtime: Ro<Runtime>,
  config: Ro<ProcConfig>,
  byPid: Ro<ReadonlyMap<number, ProcSeed>>,
): Readonly<Record<string, unknown>> {
  const readFile = async (target: string, encoding?: 'utf8'): Promise<string | Buffer> => await readProcFile(
    runtime,
    config,
    byPid,
    target,
    encoding,
  );

  const stat = async (target: string): Promise<unknown> => {
    const pid: number | undefined = parseProcPid(target);
    if (typeof pid === 'undefined') {
      return await runtime.fs.stat(target);
    }
    return await Promise.resolve(statProc(byPid, pid));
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

/** Shared synthetic /proc filesystem overrides for process tool tests. */
export const runtimeSupport = {
  makeOverrides,
  makeStatRow,
};
