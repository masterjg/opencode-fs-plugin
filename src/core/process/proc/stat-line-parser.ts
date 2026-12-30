import { CollectionSizes } from '@/core/collection-sizes.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { ProcessInfo } from '@/core/process/process-info.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const MINIMUM_TAIL_FIELDS = 22;

const PAGE_SIZE = 4096;

const PPID_INDEX = 1;

const RSS_INDEX = 21;

const START_TIME_INDEX = 19;

const TAIL_FIELD_OFFSET = 2;

const THREADS_INDEX = 17;

/**
 * Parses one /proc/[pid]/stat row and optional command line.
 */
export class StatLineParser {
  private readonly pageSize: number = PAGE_SIZE;

  /**
   * Processes the command.
   *
   * @param cmdline The cmdline input.
   * @param comm The comm input.
   * @returns The resulting value.
   */
  private static processCommand(cmdline: Ro<Buffer | undefined>, comm: string): string {
    if (typeof cmdline === 'undefined') {
      return comm;
    }
    const commandText: string = cmdline
      .toString('utf8')
      .split('\0')
      .filter(Boolean)
      .join(' ');
    return commandText.length > CollectionSizes.empty ? commandText : comm;
  }

  /**
   * Parses the configured value.
   *
   * @param pid The pid input.
   * @param text The text input.
   * @param cmdline The cmdline input.
   * @param uid The uid input.
   * @returns The resulting value.
   */
  public parse(
    pid: number,
    text: string,
    cmdline: Ro<Buffer | undefined>,
    uid: number,
  ): ProcessInfo | undefined {
    const open: number = text.indexOf('(');
    const close: number = text.lastIndexOf(')');
    if (open === SequenceIndexes.notFound || close < open) {
      return NO_VALUE;
    }
    const comm: string = text.slice(open + SequenceIndexes.next, close);
    const tail: string[] = text.slice(close + TAIL_FIELD_OFFSET).trim()
      .split(/\s+/u);
    if (tail.length < MINIMUM_TAIL_FIELDS) {
      return NO_VALUE;
    }
    return {
      comm,
      command: StatLineParser.processCommand(cmdline, comm),
      pid,
      ppid: Number(tail[PPID_INDEX]),
      rssBytes: Number(tail[RSS_INDEX]) * this.pageSize,
      startTime: Number(tail[START_TIME_INDEX]),
      state: String(tail[SequenceIndexes.first]),
      threads: Number(tail[THREADS_INDEX]),
      uid,
    };
  }
}
