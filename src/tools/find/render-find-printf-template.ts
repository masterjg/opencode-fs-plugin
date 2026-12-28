import type { FindPrintfTemplate } from './find-printf-template.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { PrintfValues } from './printf-values.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Stats } from 'node:fs';
import type { TextUtilities } from '@/core/support/text/text-utilities.js';
import { THOUSAND } from '@/core/support/numbers/thousand.js';
import { TWO } from '@/core/support/numbers/two.js';
import { ZERO } from '@/core/support/numbers/zero.js';

type PrintfTimeField = 'A' | 'C' | 'T';

interface DirectiveResult {
  readonly index: number;
  readonly text: string;
}

/** Expands GNU find printf templates against resolved directive values. */
export class RenderFindPrintfTemplate implements FindPrintfTemplate {
  private readonly absent: undefined = NO_VALUE;

  private readonly texts: Ro<TextUtilities>;

  private readonly thousand: number = THOUSAND;

  private readonly zero: number = ZERO;

  /** Creates a template renderer from text utilities. */
  public constructor(texts: Ro<TextUtilities>) {
    this.texts = texts;
  }

  /** Walks the template applying escapes and directives. */
  public apply(
    stats: Ro<Stats>,
    format: string,
    values: Ro<PrintfValues>,
  ): string {
    let output: string = '';
    let index: number = this.zero;
    while (index < format.length) {
      const char: string = format.charAt(index);
      if (char === '\\') {
        output += this.escapeChar(format[index + ONE]);
        index += TWO;
      } else if (char === '%') {
        const rendered: DirectiveResult = this.directive(
          format,
          index,
          stats,
          values,
        );
        output += rendered.text;
        index = rendered.index + ONE;
      } else {
        output += char;
        index += ONE;
      }
    }
    return output;
  }

  /** Expands one percent directive at the current template index. */
  private directive(
    format: string,
    index: number,
    stats: Ro<Stats>,
    values: Ro<PrintfValues>,
  ): DirectiveResult {
    const next: string | undefined = format[index + ONE];
    if (typeof next === 'undefined') {
      return { index, text: '%' };
    }
    if (next === '%') {
      return { index: index + ONE, text: '%' };
    }
    const time: PrintfTimeField | undefined = this.timeField(next);
    if (typeof time !== 'undefined' && format[index + TWO] === '@') {
      return {
        index: index + TWO,
        text: this.epochSeconds(stats, time),
      };
    }
    return { index: index + ONE, text: values.get(next) ?? `%${next}` };
  }

  /** Formats an epoch-seconds directive. */
  private epochSeconds(stats: Ro<Stats>, field: PrintfTimeField): string {
    let value: number = stats.mtimeMs;
    if (field === 'A') {
      value = stats.atimeMs;
    } else if (field === 'C') {
      value = stats.ctimeMs;
    }
    return String(Math.floor(value / this.thousand));
  }

  /** Decodes one backslash escape, including NUL. */
  private escapeChar(escaped: string | undefined): string {
    const value: string = escaped ?? '';
    return value === '0' ? '\0' : this.texts.decodeCharEscape(value);
  }

  /** Classifies an epoch-time directive letter. */
  private timeField(field: string): PrintfTimeField | undefined {
    if (field === 'A' || field === 'C' || field === 'T') {
      return field;
    }
    return this.absent;
  }
}
