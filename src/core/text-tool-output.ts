import { textResult, type ToolResult } from './types.js';
import type { DeepReadonly } from './readonly.js';
import { ZERO } from './numbers.js';

/** One output or input text line and whether it had a terminator. */
export interface TextLine {
  readonly newline: boolean;
  readonly text: string;
}

/**
 * Renders every input line, allowing one line to expand into several rows.
 * @param stream - Input line stream.
 * @param render - Per-line renderer.
 * @returns Rendered rows in input order.
 */
export const mapLines = async function mapLines(
  stream: DeepReadonly<AsyncIterable<TextLine>>,
  render: (line: TextLine) => string | readonly string[],
): Promise<string[]> {
  const output: string[] = [];
  for await (const line of stream) {
    const rendered: string | readonly string[] = render(line);
    if (typeof rendered === 'string') {
      output.push(rendered);
    } else {
      output.push(...rendered);
    }
  }
  return output;
};

/**
 * Tests whether any named boolean flag is true.
 * @param flags - Flag container.
 * @param keys - Flag names to test.
 * @returns True when at least one named flag is true.
 */
export const anyTrue = function anyTrue<T extends object>(flags: T, keys: readonly (keyof T)[]): boolean {
  return keys.some((key: keyof T): boolean => flags[key] === true);
};

/**
 * Renders rows as newline-terminated text.
 * @param rows - Output rows.
 * @returns The text result and its row count.
 */
export const newlineResult = function newlineResult(rows: readonly string[]): ToolResult {
  return textResult(rows.map((row: string): string => `${row}\n`).join(''), { lines: rows.length });
};

/**
 * Joins rows that already carry their own terminators.
 * @param rows - Output rows.
 * @returns The text result and its row count.
 */
export const joinedResult = (rows: readonly string[]): ToolResult => textResult(rows.join(''), { lines: rows.length });

/**
 * Renders rows as one newline-terminated block.
 * @param rows - Output rows.
 * @param metadata - Result metadata; defaults to the row count.
 * @returns The text result.
 */
export const blockResult = function blockResult(
  rows: readonly string[],
  metadata: DeepReadonly<Record<string, unknown>> = { lines: rows.length },
): ToolResult {
  return textResult(rows.length > ZERO ? `${rows.join('\n')}\n` : '', metadata);
};
