import type { CutInput } from './cut-input.js';
import type { CutMode } from './cut-mode.js';
import type { CutRange } from './cut-range.js';
import type { CutRangeSelecting } from './cut-range-selecting.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TextLine } from '@/tools/shared/text/text-line.js';
import type { TextUtilities } from '@/core/support/text/text-utilities.js';

const DEFAULT_DELIMITER = '\t';

/** Selects cut fields, code points, or bytes from decoded input lines. */
export class CutLineSelector implements CutRangeSelecting {
  private readonly one: number = ONE;

  private readonly text: Ro<TextUtilities>;

  public constructor(text: Ro<TextUtilities>) {
    this.text = text;
  }

  private static isSelected(position: number, ranges: readonly CutRange[]): boolean {
    for (const range of ranges) {
      if (position >= range.start && position <= range.end) {
        return true;
      }
    }
    return false;
  }

  public cutLine(
    line: Ro<TextLine>,
    mode: CutMode,
    ranges: readonly CutRange[],
    input: Ro<CutInput>,
  ): string {
    if (mode === 'fields') {
      return this.cutFields(
        line.text,
        input,
        ranges,
      );
    }
    return this.select(
      this.units(line.text, mode),
      ranges,
      input.complement ?? false,
    ).join('');
  }

  private cutFields(
    text: string,
    input: Ro<CutInput>,
    ranges: readonly CutRange[],
  ): string {
    const delimiter: string = input.delimiter ?? DEFAULT_DELIMITER;
    if ((input.onlyDelimited ?? false) && !text.includes(delimiter)) {
      return text;
    }
    const fields: string[] = text.split(delimiter);
    const selected: string[] = this.select(
      fields,
      ranges,
      input.complement ?? false,
    );
    return selected.join(input.outputDelimiter ?? delimiter);
  }

  private select(
    items: readonly string[],
    ranges: readonly CutRange[],
    complement: boolean,
  ): string[] {
    const output: string[] = [];
    let position: number = this.one;
    for (const item of items) {
      const selected: boolean = CutLineSelector.isSelected(position, ranges);
      if (selected !== complement) {
        output.push(item);
      }
      position += this.one;
    }
    return output;
  }

  private units(text: string, mode: CutMode): string[] {
    if (mode === 'chars') {
      return this.text.codePoints(text);
    }
    const bytes: string[] = [];
    for (const byte of Buffer.from(text, 'utf8')) {
      bytes.push(String.fromCharCode(byte));
    }
    return bytes;
  }
}
