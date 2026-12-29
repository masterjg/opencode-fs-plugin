import type { Input as CatInput } from '../input.js';
import type { Formatter as CatLineFormatter } from './formatter.js';
import type { Numberer as CatLineNumberer } from './numberer.js';

import { ONE } from '@/core/support/numbers/digits/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Line as TextLine } from '@/core/text/line/line.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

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

  private readonly one: number = ONE;

  private readonly zero: number = ZERO;

  public constructor(formatter: CatLineFormatter, numberer: CatLineNumberer) {
    this.formatter = formatter;
    this.numberer = numberer;
  }

  public async render(
    stream: Ro<AsyncIterable<TextLine>>,
    input: Ro<CatInput>,
  ): Promise<string[]> {
    const rows: string[] = [];
    let count: number = this.zero;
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
      next += this.one;
      text = this.numberer.number(text, next);
    }
    const suffix: string = line.newline ? this.newline : '';
    return { count: next, text: `${text}${suffix}` };
  }
}
