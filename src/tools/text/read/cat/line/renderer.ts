import type { Input as CatInput } from '@/tools/text/read/cat/input.js';
import type { Formatter as CatLineFormatter } from '@/tools/text/read/cat/line/formatter.js';
import type { Numberer as CatLineNumberer } from '@/tools/text/read/cat/line/numberer.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Line as TextLine } from '@/core/text/line/line.js';

const NEWLINE = '\n';

interface RenderedLine {
  readonly count: number;
  readonly text: string;
}

/** Renders cat lines with optional numbering and blank-line squeezing. */
export class Renderer {
  private readonly formatter: CatLineFormatter;

  private readonly newline: string = NEWLINE;

  private readonly numberer: CatLineNumberer;

  public constructor(formatter: CatLineFormatter, numberer: CatLineNumberer) {
    this.formatter = formatter;
    this.numberer = numberer;
  }

  public async render(
    stream: Ro<AsyncIterable<TextLine>>,
    input: Ro<CatInput>,
  ): Promise<string[]> {
    const rows: string[] = [];
    let count: number = CollectionSizes.empty;
    let blank: boolean = false;
    for await (const line of stream) {
      const squeezed: boolean = (input.squeezeBlank ?? false) && line.text === '';

      const repeated: boolean = squeezed && blank;
      blank = squeezed;
      if (repeated) {
        continue;
      }
      const rendered: RenderedLine = this.renderLine(
        line,
        input,
        count,
      );

      const { count: nextCount, text } = rendered;
      count = nextCount;
      rows.push(text);
    }
    return rows;
  }

  private renderLine(
    line: Ro<TextLine>,
    input: Ro<CatInput>,
    count: number,
  ): RenderedLine {
    let text: string = this.formatter.format(
      line.text,
      line.newline,
      input,
    );
    let next: number = count;
    if (this.formatter.shouldNumber(line.text, input)) {
      next += SequenceIndexes.next;
      text = this.numberer.number(text, next);
    }
    const suffix: string = line.newline ? this.newline : '';
    return { count: next, text: `${text}${suffix}` };
  }
}
