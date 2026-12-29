import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Input as NlInput } from '@/tools/text/read/nl/input.js';
import type { Ro } from '@/core/readonly/ro.js';
import { TextColumnWidths } from '@/tools/text/shared/text-column-widths.js';
import type { Line as TextLine } from '@/core/text/line/line.js';

const BLANK = ' ';

const DEFAULT_SEPARATOR = '\t';

const NEWLINE = '\n';

/** Formats nl lines with right-aligned numbers or blank padding. */
export class LineFormatter {
  private readonly blank: string = BLANK;

  private readonly defaultSeparator: string = DEFAULT_SEPARATOR;

  private readonly newline: string = NEWLINE;

  private readonly nonBlankThreshold: number = CollectionSizes.empty;

  public format(
    line: Ro<TextLine>,
    value: number,
    input: Ro<NlInput>,
    numbered: boolean,
  ): string {
    const width: number = input.width ?? TextColumnWidths.lineNumberColumn;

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
    return all || line.text.length > this.nonBlankThreshold;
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
