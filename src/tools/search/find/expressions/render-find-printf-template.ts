import { NO_VALUE } from '@/core/no-value.js';
import type { PrintfValues } from '@/tools/search/find/expressions/printf-values.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Stats } from 'node:fs';
import { TimeUnits } from '@/core/time-units.js';
import type { UnicodeTextUtilities } from '@/core/unicode-text-utilities.js';

const ESCAPE_SEQUENCE_LENGTH = 2;

const TIME_DIRECTIVE_TERMINATOR_OFFSET = 2;

type PrintfTimeField = 'A' | 'C' | 'T';

interface DirectiveResult {
  readonly index: number;
  readonly text: string;
}

/**
 * Expands GNU find printf templates against resolved directive values.
 */
export class RenderFindPrintfTemplate {
  private readonly absent: undefined = NO_VALUE;

  private readonly millisecondsPerSecond: number = TimeUnits.millisecondsPerSecond;

  private readonly texts: Ro<UnicodeTextUtilities>;

  /**
   * Creates a template renderer from text utilities.
   *
   * @param texts The texts input.
   */
  public constructor(texts: Ro<UnicodeTextUtilities>) {
    this.texts = texts;
  }

  /**
   * Walks the template applying escapes and directives.
   *
   * @param stats The stats input.
   * @param format The format input.
   * @param values The values input.
   * @returns The resulting value.
   */
  public apply(
    stats: Ro<Stats>,
    format: string,
    values: Ro<PrintfValues>,
  ): string {
    let output: string = '';
    let index: number = SequenceIndexes.first;
    while (index < format.length) {
      const char: string = format.charAt(index);
      if (char === '\\') {
        output += this.escapeChar(format[index + SequenceIndexes.next]);
        index += ESCAPE_SEQUENCE_LENGTH;
      } else if (char === '%') {
        const rendered: DirectiveResult = this.directive(
          format,
          index,
          stats,
          values,
        );
        output += rendered.text;
        index = rendered.index + SequenceIndexes.next;
      } else {
        output += char;
        index += SequenceIndexes.next;
      }
    }
    return output;
  }

  /**
   * Expands one percent directive at the current template index.
   *
   * @param format The format input.
   * @param index The index input.
   * @param stats The stats input.
   * @param values The values input.
   * @returns The resulting value.
   */
  private directive(
    format: string,
    index: number,
    stats: Ro<Stats>,
    values: Ro<PrintfValues>,
  ): DirectiveResult {
    const next: string | undefined = format[index + SequenceIndexes.next];
    if (typeof next === 'undefined') {
      return { index, text: '%' };
    }
    if (next === '%') {
      return { index: index + SequenceIndexes.next, text: '%' };
    }
    const time: PrintfTimeField | undefined = this.timeField(next);
    if (typeof time !== 'undefined' && format[index + TIME_DIRECTIVE_TERMINATOR_OFFSET] === '@') {
      return {
        index: index + TIME_DIRECTIVE_TERMINATOR_OFFSET,
        text: this.epochSeconds(stats, time),
      };
    }
    return { index: index + SequenceIndexes.next, text: values.get(next) ?? `%${next}` };
  }

  /**
   * Formats an epoch-seconds directive.
   *
   * @param stats The stats input.
   * @param field The field input.
   * @returns The resulting value.
   */
  private epochSeconds(stats: Ro<Stats>, field: PrintfTimeField): string {
    let value: number = stats.mtimeMs;
    if (field === 'A') {
      value = stats.atimeMs;
    } else if (field === 'C') {
      value = stats.ctimeMs;
    }
    return String(Math.floor(value / this.millisecondsPerSecond));
  }

  /**
   * Decodes one backslash escape, including NUL.
   *
   * @param escaped The escaped input.
   * @returns The resulting value.
   */
  private escapeChar(escaped: string | undefined): string {
    const value: string = escaped ?? '';
    return value === '0' ? '\0' : this.texts.decodeCharEscape(value);
  }

  /**
   * Classifies an epoch-time directive letter.
   *
   * @param field The field input.
   * @returns The resulting value.
   */
  private timeField(field: string): PrintfTimeField | undefined {
    if (field === 'A' || field === 'C' || field === 'T') {
      return field;
    }
    return this.absent;
  }
}
