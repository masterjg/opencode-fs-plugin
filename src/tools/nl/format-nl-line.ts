import type { NlInput } from './nl-input.js';
import type { NlLineFormatting } from './nl-line-formatting.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SIX } from '@/core/support/numbers/six.js';
import type { TextLine } from '@/tools/shared/text/text-line.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const BLANK = ' ';
const DEFAULT_SEPARATOR = '\t';
const NEWLINE = '\n';

/** Formats nl lines with right-aligned numbers or blank padding. */
export class NlLineFormatter implements NlLineFormatting {
  private readonly blank: string = BLANK;

  private readonly defaultSeparator: string = DEFAULT_SEPARATOR;

  private readonly defaultWidth: number = SIX;

  private readonly newline: string = NEWLINE;

  private readonly zero: number = ZERO;

  public format(
    line: Ro<TextLine>,
    value: number,
    input: Ro<NlInput>,
    numbered: boolean,
  ): string {
    const width: number = input.width ?? this.defaultWidth;
    const separator: string = input.separator ?? this.defaultSeparator;
    const prefix: string = this.prefix(
      value,
      width,
      separator,
      numbered,
    );
    const end: string = line.newline ? this.newline : '';
    return `${prefix}${line.text}${end}`;
  }

  public shouldNumber(line: Ro<TextLine>, all: boolean): boolean {
    return all || line.text.length > this.zero;
  }

  private prefix(
    value: number,
    width: number,
    separator: string,
    numbered: boolean,
  ): string {
    if (numbered) {
      return `${String(value).padStart(width)}${separator}`;
    }
    return this.blank.repeat(width + separator.length);
  }
}
