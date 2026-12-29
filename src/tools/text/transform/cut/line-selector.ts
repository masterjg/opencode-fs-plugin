import type { Input as CutInput } from '@/tools/text/transform/cut/input.js';
import type { Mode as CutMode } from '@/tools/text/transform/cut/mode.js';
import type { Range as CutRange } from '@/tools/text/transform/cut/range.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Line as TextLine } from '@/core/text/line/line.js';
import type { UnicodeTextUtilities } from '@/core/unicode-text-utilities.js';

const DEFAULT_DELIMITER = '\t';

const FIELD_POSITION_STEP = 1;

const FIRST_FIELD_POSITION = 1;

/** Selects cut fields, code points, or bytes from decoded input lines. */
export class LineSelector {
  private readonly firstFieldPosition: number = FIRST_FIELD_POSITION;

  private readonly text: Ro<UnicodeTextUtilities>;

  public constructor(text: Ro<UnicodeTextUtilities>) {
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
  ): string | readonly string[] {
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
  ): string | readonly string[] {
    const delimiter: string = input.delimiter ?? DEFAULT_DELIMITER;
    if ((input.onlyDelimited ?? false) && !text.includes(delimiter)) {
      return [];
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
    let position: number = this.firstFieldPosition;
    for (const item of items) {
      const selected: boolean = LineSelector.isSelected(position, ranges);
      if (selected !== complement) {
        output.push(item);
      }
      position += FIELD_POSITION_STEP;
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
