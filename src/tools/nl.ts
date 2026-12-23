import {
  boolField,
  closedObject,
  defineTool,
  intField,
  pathsField,
  readInput,
  textField,
  type TextLine,
} from '../core/text-tool.js';
import { lines, singleChunk } from '../core/stream.js';
import {
  ONE,
  SIX,
  TWENTY,
  ZERO,
} from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';
import { textResult } from '../core/types.js';

const inputSchema = closedObject({
  all: boolField('Number blank lines too (`-ba`).'),
  paths: pathsField('Files to read. Omit to read stdin.'),
  separator: textField('Number separator (`-s`). Default: tab.'),
  start: intField('First line number (`-v`). Default: 1.', ONE),
  width: intField(
    'Number width (`-w`). Default: 6.',
    ONE,
    TWENTY,
  ),
});

interface NumberedText {
  count: number;
  text: string;
}

/**
 * Renders the line-number gutter.
 *
 * @param value - Current line number.
 * @param width - Gutter width.
 * @param separator - Number separator.
 * @param numbered - Whether this row is numbered.
 * @returns Gutter text.
 */
const linePrefix = function linePrefix(value: number, width: number, separator: string, numbered: boolean): string {
  return numbered ? `${String(value).padStart(width)}${separator}` : ' '.repeat(width + separator.length);
};

/**
 * Assembles one numbered output row.
 *
 * @param line - Input line.
 * @param value - Current line number.
 * @param width - Gutter width.
 * @param separator - Number separator.
 * @param numbered - Whether this row is numbered.
 * @returns Output row.
 */
const numberedRow = function numberedRow(
  line: TextLine,
  value: number,
  width: number,
  separator: string,
  numbered: boolean,
): string {
  const prefix: string = linePrefix(
    value,
    width,
    separator,
    numbered,
  );
  return prefix + line.text + (line.newline ? '\n' : '');
};

/**
 * Numbers the rows of the collected buffer.
 *
 * @param data - Input bytes.
 * @param input - Tool input.
 * @returns Numbered text and row count.
 */
const shouldNumberLine = function shouldNumberLine(
  input: DeepReadonly<Static<typeof inputSchema>>,
  line: DeepReadonly<TextLine>,
): boolean {
  return (input.all ?? false) || line.text.length > ZERO;
};

const numberLines = async function numberLines(
  data: DeepReadonly<Buffer>,
  input: DeepReadonly<Static<typeof inputSchema>>,
): Promise<NumberedText> {
  const width: number = input.width ?? SIX;
  const separator: string = input.separator ?? '\t';
  let number: number = (input.start ?? ONE) - ONE;
  const output: string[] = [];
  const lineStream: AsyncIterable<TextLine> = lines(singleChunk(data));
  for await (const line of lineStream) {
    const numbered: boolean = shouldNumberLine(input, line);
    if (numbered) {
      number += ONE;
    }
    output.push(numberedRow(
      line,
      number,
      width,
      separator,
      numbered,
    ));
  }
  return { count: output.length, text: output.join('') };
};
export const nlTool = defineTool(
  'source',
  'nl',
  'Number lines of files or stdin (`-ba`, `-v`, `-w`, `-s`).',
  inputSchema,
  async (ctx, input, io) => {
    const { data } = await readInput(
      ctx,
      input.paths ?? [],
      io.stdin,
    );
    const result: NumberedText = await numberLines(data, input);
    return textResult(result.text, { lines: result.count });
  },
);
