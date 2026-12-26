import { textResult, type ToolResult } from './types.js';
import type { Ro } from './readonly.js';
import { ZERO } from './numbers.js';

export interface TextLine {
  readonly newline: boolean;
  readonly text: string;
}
export const mapLines = async function mapLines(
  stream: Ro<AsyncIterable<TextLine>>,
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
export const anyTrue = function anyTrue<T extends object>(flags: T, keys: readonly (keyof T)[]): boolean {
  return keys.some((key: keyof T): boolean => flags[key] === true);
};
export const newlineResult = function newlineResult(rows: readonly string[]): ToolResult {
  return textResult(rows.map((row: string): string => `${row}\n`).join(''), { lines: rows.length });
};
export const joinedResult = (rows: readonly string[]): ToolResult => textResult(rows.join(''), { lines: rows.length });
export const blockResult = function blockResult(
  rows: readonly string[],
  metadata: Ro<Record<string, unknown>> = { lines: rows.length },
): ToolResult {
  return textResult(rows.length > ZERO ? `${rows.join('\n')}\n` : '', metadata);
};
