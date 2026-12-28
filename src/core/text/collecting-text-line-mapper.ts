import type { Ro } from '@/core/support/readonly/ro.js';
import type { TextLine } from './text-line.js';
import type { TextLineMapper } from './text-line-mapper.js';

/** Collects rendered rows from an async stream of text lines. */
export class CollectingTextLineMapper implements TextLineMapper {
  private readonly noRows: readonly string[] = [];

  public async map(
    stream: Ro<AsyncIterable<TextLine>>,
    render: (line: Ro<TextLine>) => string | readonly string[],
  ): Promise<string[]> {
    const output: string[] = [...this.noRows];
    for await (const line of stream) {
      const rendered: string | readonly string[] = render(line);
      if (typeof rendered === 'string') {
        output.push(rendered);
      } else {
        output.push(...rendered);
      }
    }
    return output;
  }
}
