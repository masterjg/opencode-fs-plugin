import type { Buf, Ro } from '../core/readonly.js';
import {
  type Ctx,
  type IO,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { lines, singleChunk } from '../core/stream.js';
import {
  ONE,
  SIX,
  TWENTY,
  ZERO,
} from '../core/numbers.js';
import { readInput, type TextLine } from '../core/text-tool.js';
import {
  schemaArray,
  schemaBoolean,
  schemaInteger,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { sourceTool } from '../core/tool-spec.js';
import type { Static } from '@sinclair/typebox';

type InputSchemaInput = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    all: schemaOptional(schemaBoolean({ description: 'Number blank lines too (`-ba`).' })),
    paths: schemaOptional(
      schemaArray(schemaString({ minLength: ONE }), { description: 'Files to read. Omit to read stdin.' }),
    ),
    separator: schemaOptional(schemaString({ description: 'Number separator (`-s`). Default: tab.' })),
    start: schemaOptional(
      schemaInteger({ description: 'First line number (`-v`). Default: 1.', minimum: ONE }),
    ),
    width: schemaOptional(
      schemaInteger(
        {
          description: 'Number width (`-w`). Default: 6.',
          maximum: TWENTY,
          minimum: ONE,
        },
      ),
    ),
  },
  { additionalProperties: false },
);
interface NumberedText {
  count: number;
  text: string;
}
const linePrefix = function linePrefix(value: number, width: number, separator: string, numbered: boolean): string {
  return numbered ? `${String(value).padStart(width)}${separator}` : ' '.repeat(width + separator.length);
};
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
const shouldNumberLine = function shouldNumberLine(input: Ro<InputSchemaInput>, line: Ro<TextLine>): boolean {
  return (input.all ?? false) || line.text.length > ZERO;
};
const numberLines = async function numberLines(data: Buf, input: Ro<InputSchemaInput>): Promise<NumberedText> {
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
const runNl = async (ctx: Ctx, input: Ro<InputSchemaInput>, io: Ro<IO>): ToolPromise => {
  const { data } = await readInput(ctx, { input, io });
  const result: NumberedText = await numberLines(data, input);
  return textResult(result.text, { lines: result.count });
};
export const nlTool: ToolSpec<InputSchemaInput> = sourceTool<InputSchemaInput>(
  'nl',
  'Number lines of files or stdin (`-ba`, `-v`, `-w`, `-s`).',
  [inputSchema, runNl],
);
