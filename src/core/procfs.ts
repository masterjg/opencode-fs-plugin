import {
  NINETEEN,
  NUMBER_21,
  NUMBER_22,
  ONE,
  PAGE_SIZE,
  SEVENTEEN,
  TWO,
  ZERO,
} from './numbers.js';
import type { DeepReadonly } from './readonly.js';
import { fs } from './runtime.js';
import { mapLimit } from './parallel.js';
import { NO_VALUE } from './absent.js';
import type { Stats } from 'node:fs';

export interface ProcessInfo {
  readonly comm: string;
  readonly command: string;
  readonly pid: number;
  readonly ppid: number;
  readonly rssBytes: number;
  readonly startTime: number;
  readonly state: string;
  readonly threads: number;
  readonly uid: number;
}

/**
 * Decodes a process command line, falling back to its comm when empty.
 *
 * @param cmdline - Raw NUL-separated command line bytes.
 * @param comm - Process name fallback.
 * @returns The display command text.
 */
const processCommand = (cmdline: DeepReadonly<Buffer | undefined>, comm: string): string => {
  if (typeof cmdline === 'undefined') {
    return comm;
  }
  const commandText: string = cmdline
    .toString('utf8')
    .split('\0')
    .filter(Boolean)
    .join(' ');
  return commandText.length > ZERO ? commandText : comm;
};

/**
 * Parses a /proc stat line into process metadata.
 *
 * @param pid - Process id.
 * @param text - Contents of the stat file.
 * @param cmdline - Raw command line bytes, when available.
 * @param uid - Process owner id.
 * @returns Process metadata, or undefined when the line is malformed.
 */
export const parseStat = function parseStat(
  pid: number,
  text: string,
  cmdline: DeepReadonly<Buffer | undefined>,
  uid: number,
): ProcessInfo | undefined {
  const open: number = text.indexOf('(');
  const close: number = text.lastIndexOf(')');
  if (open < ZERO || close < open) {
    return NO_VALUE;
  }
  const comm: string = text.slice(open + ONE, close);
  const tail: string[] = text.slice(close + TWO).trim()
    .split(/\s+/u);
  if (tail.length < NUMBER_22) {
    return NO_VALUE;
  }
  return {
    comm,
    command: processCommand(cmdline, comm),
    pid,
    ppid: Number(tail[ONE]),
    rssBytes: Number(tail[NUMBER_21]) * PAGE_SIZE,
    startTime: Number(tail[NINETEEN]),
    state: String(tail[ZERO]),
    threads: Number(tail[SEVENTEEN]),
    uid,
  };
};

/**
 * Reads one process from /proc.
 *
 * @param pid -
 * @returns
 */
export const readProcess = async function readProcess(pid: number): Promise<ProcessInfo | undefined> {
  const base: string = `/proc/${String(pid)}`;
  const [
    statText,
    cmdline,
    stats,
  ]: [
string | undefined,
Buffer | undefined,
Stats | undefined,
  ] = await Promise.all([
    fs.readFile(`${base}/stat`, 'utf8').catch((): undefined => NO_VALUE),
    fs.readFile(`${base}/cmdline`).catch((): undefined => NO_VALUE),
    fs.stat(base).catch((): undefined => NO_VALUE),
  ]);
  if (typeof statText === 'undefined' || typeof stats === 'undefined') {
    return NO_VALUE;
  }
  return parseStat(
    pid,
    statText,
    cmdline,
    stats.uid,
  );
};

/**
 * Read `/proc` with bounded parallelism; vanished processes are skipped.
 *
 * @param concurrency -
 * @param signal -
 * @returns
 */
export const listProcesses = async function listProcesses(
  concurrency: number,
  signal?: DeepReadonly<AbortSignal>,
): Promise<ProcessInfo[]> {
  const entries: string[] = await fs.readdir('/proc');
  const pids: number[] = entries.filter((name: string): boolean => (/^\d+$/u).test(name)).map(Number);
  const rows: (ProcessInfo | undefined)[] = await mapLimit(
    pids,
    Math.max(ONE, concurrency),
    async (pid: number): Promise<ProcessInfo | undefined> => await readProcess(pid),
    signal,
  );
  return rows.filter((row: ProcessInfo | undefined): row is ProcessInfo => typeof row !== 'undefined');
};

const SIGNAL_ENTRIES: readonly (readonly [string, NodeJS.Signals])[] = [
  ['CHLD', 'SIGCHLD'],
  ['CONT', 'SIGCONT'],
  ['HUP', 'SIGHUP'],
  ['INT', 'SIGINT'],
  ['KILL', 'SIGKILL'],
  ['QUIT', 'SIGQUIT'],
  ['STOP', 'SIGSTOP'],
  ['TERM', 'SIGTERM'],
  ['USR1', 'SIGUSR1'],
  ['USR2', 'SIGUSR2'],
];
export const SIGNALS: Readonly<Record<string, NodeJS.Signals>> = Object.fromEntries(SIGNAL_ENTRIES);
