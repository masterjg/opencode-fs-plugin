import { NO_VALUE } from '@/core/no-value.js';
import type { Seed as ProcSeed } from '@support/tools/system/process/seed.js';
import type { Ro } from '@/core/readonly/ro.js';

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

/**
 * Handles the missing error operation.
 *
 * @returns The resulting value.
 */
const missingError = (): Error => Object.assign(new Error('missing'), { code: 'ENOENT' });

/**
 * Creates the stat row.
 *
 * @param pid The pid input.
 * @param seed The seed input.
 * @returns The resulting value.
 */
const makeStatRow = function makeStatRow(pid: number, seed: Ro<ProcSeed>): string {
  const fields: string[] = DEFAULT_TAIL.split(' ');
  fields[STATE_INDEX] = seed.state ?? 'S';
  fields[PPID_INDEX] = String(seed.ppid ?? DEFAULT_PPID);
  fields[THREADS_INDEX] = String(seed.threads ?? DEFAULT_THREADS);
  fields[START_TIME_INDEX] = String(seed.startTime ?? DEFAULT_START_TIME);
  fields[RSS_INDEX] = String(seed.rssPages ?? DEFAULT_RSS_PAGES);
  return `${String(pid)} (${seed.comm}) ${fields.join(' ')}`;
};

/**
 * Parses the proc target.
 *
 * @param target The target input.
 * @returns The resulting value.
 */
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

/**
 * Parses the proc pid.
 *
 * @param target The target input.
 * @returns The resulting value.
 */
const parseProcPid = function parseProcPid(target: string): number | undefined {
  const parts: string[] = target.split('/');
  if (parts.length !== PROC_PID_TARGET_PARTS || parts[PROC_MARKER_INDEX] !== 'proc') {
    return NO_VALUE;
  }
  const pid: number = Number(parts[PROC_PID_INDEX]);
  return Number.isInteger(pid) ? pid : NO_VALUE;
};

/**
 * Handles the stat proc operation.
 *
 * @param byPid The by pid input.
 * @param pid The pid input.
 * @returns The resulting value.
 */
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

/**
 * Shared synthetic /proc stat parsing and error helpers.
 */
export const statSupport = {
  makeStatRow,
  missingError,
  parseProcPid,
  parseProcTarget,
  statProc,
};
