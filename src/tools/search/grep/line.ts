import type { LineRequest as GrepLineRequest } from '@/tools/search/grep/line-request.js';
import type { Options as GrepOptions } from '@/tools/search/grep/options.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const CONTEXT_SEPARATOR = '-';

const MATCH_SEPARATOR = ':';

/**
 * Formats one buffer's match and context rows for grep output.
 */
export class Line {
  public readonly name: string;

  public readonly options: Ro<GrepOptions>;

  public readonly rows: readonly string[];

  private readonly contextSeparator: string = CONTEXT_SEPARATOR;

  private readonly matchSeparator: string = MATCH_SEPARATOR;

  /**
   * Captures the buffer name, resolved options, and input rows.
   *
   * @param request The request input.
   */
  public constructor(request: Ro<GrepLineRequest>) {
    const {
      name,
      options,
      rows,
    } = request;
    this.name = name;
    this.options = options;
    this.rows = rows;
  }

  /**
   * Renders a match or context row with optional prefix and line number.
   *
   * @param index The index input.
   * @param current The current input.
   * @returns The resulting value.
   */
  public contextLine(index: number, current: number): string {
    const separator: string = current === index ? this.matchSeparator : this.contextSeparator;
    const prefix: string = this.options.showName ? `${this.name}${separator}` : '';
    const numberPrefix: string = this.options.input.lineNumbers ?? false
      ? `${String(current + SequenceIndexes.next)}${separator}`
      : '';
    return `${prefix}${numberPrefix}${String(this.rows[current])}`;
  }

  /**
   * Emits every matching substring of one row for only-matching output.
   *
   * @param row The row input.
   * @param index The index input.
   * @returns The resulting value.
   */
  public emitMatches(row: string, index: number): string[] {
    const lines: string[] = [];
    const namePrefix: string = this.options.showName ? `${this.name}${this.matchSeparator}` : '';
    const numberPrefix: string = this.options.input.lineNumbers ?? false
      ? `${String(index + SequenceIndexes.next)}${this.matchSeparator}`
      : '';
    for (const match of row.matchAll(this.freshRegex())) {
      lines.push(`${namePrefix}${numberPrefix}${match[SequenceIndexes.first]}`);
    }
    return lines;
  }

  /**
   * Returns a fresh regular expression copy resetting match state.
   *
   * @returns The resulting value.
   */
  public freshRegex(): RegExp {
    return new RegExp(this.options.regex.source, this.options.regex.flags);
  }

  /**
   * Tests one row against the regex honoring the invert flag.
   *
   * @param row The row input.
   * @returns The resulting value.
   */
  public matches(row: string): boolean {
    const isMatch: boolean = this.freshRegex().test(row);
    return this.options.input.invert ?? false ? !isMatch : isMatch;
  }
}
