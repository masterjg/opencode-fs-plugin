import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Line as GrepLine } from '@/tools/search/grep/line.js';
import type { Run as GrepRun } from '@/tools/search/grep/run.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const SEPARATOR = ':';

/**
 * Applies row matching, context, summary, and limit rules to one buffer.
 */
export class MatchGrepLine {
  private readonly firstRowIndex: number = SequenceIndexes.first;

  private readonly separator: string = SEPARATOR;

  /**
   * Scans every row and returns the accumulated match state.
   *
   * @param line The line input.
   * @returns The resulting value.
   */
  public run(line: Ro<GrepLine>): GrepRun {
    let state: GrepRun = {
      count: CollectionSizes.empty,
      lastPrinted: SequenceIndexes.notFound,
      lines: [],
      matched: false,
    };
    for (let index: number = SequenceIndexes.first; index < line.rows.length; index += SequenceIndexes.next) {
      state = this.runRow(
        index,
        line,
        state,
      );
      const maxCount: number | undefined = line.options.maxCount;
      if (typeof maxCount !== 'undefined' && state.matched && state.count >= maxCount) {
        break;
      }
    }
    return this.finishSearch(line, state);
  }

  /**
   * Formats the trailing count line when count output is enabled.
   *
   * @param line The line input.
   * @param state The state input.
   * @returns The resulting value.
   */
  private countLine(line: Ro<GrepLine>, state: Ro<GrepRun>): string | undefined {
    if (!(line.options.input.count ?? false)) {
      return NO_VALUE;
    }
    const maxCount: number | undefined = line.options.maxCount;
    const shown: number = Math.min(state.count, maxCount ?? state.count);
    const prefix: string = line.options.showName ? `${line.name}${this.separator}` : '';
    return `${prefix}${String(shown)}`;
  }

  /**
   * Emits the matched row and its before/after context window.
   *
   * @param index The index input.
   * @param line The line input.
   * @param state The state input.
   * @returns The resulting value.
   */
  private emitContext(index: number, line: Ro<GrepLine>, state: Ro<GrepRun>): GrepRun {
    const start: number = Math.max(this.firstRowIndex, index - line.options.before);
    const end: number = Math.min(
      line.rows.length + SequenceIndexes.previous,
      index + line.options.after,
    );
    const lines: string[] = [...state.lines];
    let lastPrinted: number = state.lastPrinted;
    for (let current: number = start; current <= end; current += SequenceIndexes.next) {
      if (current <= lastPrinted) {
        continue;
      }
      lines.push(line.contextLine(index, current));
      lastPrinted = current;
    }
    return {
      ...state,
      lastPrinted,
      lines,
    };
  }

  /**
   * Routes one selected row through summary, match, or context output.
   *
   * @param row The row input.
   * @param index The index input.
   * @param line The line input.
   * @param state The state input.
   * @returns The resulting value.
   */
  private emitRow(
    row: string,
    index: number,
    line: Ro<GrepLine>,
    state: Ro<GrepRun>,
  ): GrepRun {
    if (line.options.summary) {
      if ((line.options.input.filesWithMatches ?? false) && !state.lines.includes(line.name)) {
        return {
          ...state,
          lines: [...state.lines, line.name],
        };
      }
      return state;
    }
    if (line.options.input.onlyMatching ?? false) {
      return {
        ...state,
        lines: [...state.lines, ...line.emitMatches(row, index)],
      };
    }
    return this.emitContext(
      index,
      line,
      state,
    );
  }

  /**
   * Appends count and unmatched summary lines before returning state.
   *
   * @param line The line input.
   * @param state The state input.
   * @returns The resulting value.
   */
  private finishSearch(line: Ro<GrepLine>, state: Ro<GrepRun>): GrepRun {
    const lines: string[] = [...state.lines];
    const counted: string | undefined = this.countLine(line, state);
    if (typeof counted !== 'undefined') {
      lines.push(counted);
    }
    if ((line.options.input.filesWithoutMatch ?? false) && !state.matched) {
      lines.push(line.name);
    }
    return {
      ...state,
      lines,
    };
  }

  /**
   * Tests and emits one row, incrementing state only on a match.
   *
   * @param index The index input.
   * @param line The line input.
   * @param state The state input.
   * @returns The resulting value.
   */
  private runRow(index: number, line: Ro<GrepLine>, state: Ro<GrepRun>): GrepRun {
    const row: string = String(line.rows[index]);
    if (!line.matches(row)) {
      return state;
    }
    const next: GrepRun = {
      ...state,
      count: state.count + CollectionSizes.single,
      matched: true,
    };
    return this.emitRow(
      row,
      index,
      line,
      next,
    );
  }
}
