import type { Ro } from '@/core/readonly/ro.js';
import type { Line as TextLine } from '@/core/text/line/line.js';

/**
 * Collects rendered rows from an async stream of text lines.
 */
export class CollectingTextLineMapper {
  private readonly noRows: readonly string[] = [];

  /**
   * Maps the configured value.
   *
   * @param stream The stream input.
   * @param render The render input.
   * @returns The resulting value.
   */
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
