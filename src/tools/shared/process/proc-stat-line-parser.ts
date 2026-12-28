import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { ProcessInfo } from '@/tools/shared/process/process-info.js';
import type { ProcStatParser } from '@/tools/shared/process/proc-stat-parser.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { TWO } from '@/core/support/numbers/two.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const MINIMUM_TAIL_FIELDS = 22;
const PAGE_SIZE = 4096;
const PPID_INDEX = 1;
const RSS_INDEX = 21;
const START_TIME_INDEX = 19;
const THREADS_INDEX = 17;

/** Parses one /proc/[pid]/stat row and optional command line. */
export class ProcStatLineParser implements ProcStatParser {
  private readonly pageSize: number = PAGE_SIZE;

  private readonly zero: number = ZERO;

  public parse(
    pid: number,
    text: string,
    cmdline: Ro<Buffer | undefined>,
    uid: number,
  ): ProcessInfo | undefined {
    const open: number = text.indexOf('(');
    const close: number = text.lastIndexOf(')');
    if (open < this.zero || close < open) {
      return NO_VALUE;
    }
    const comm: string = text.slice(open + ONE, close);
    const tail: string[] = text.slice(close + TWO).trim()
      .split(/\s+/u);
    if (tail.length < MINIMUM_TAIL_FIELDS) {
      return NO_VALUE;
    }
    return {
      comm,
      command: this.processCommand(cmdline, comm),
      pid,
      ppid: Number(tail[PPID_INDEX]),
      rssBytes: Number(tail[RSS_INDEX]) * this.pageSize,
      startTime: Number(tail[START_TIME_INDEX]),
      state: String(tail[ZERO]),
      threads: Number(tail[THREADS_INDEX]),
      uid,
    };
  }

  private processCommand(cmdline: Ro<Buffer | undefined>, comm: string): string {
    if (typeof cmdline === 'undefined') {
      return comm;
    }
    const commandText: string = cmdline
      .toString('utf8')
      .split('\0')
      .filter(Boolean)
      .join(' ');
    return commandText.length > this.zero ? commandText : comm;
  }
}
