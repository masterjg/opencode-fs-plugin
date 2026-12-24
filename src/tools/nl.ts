import type { Buf, Ro } from '../core/readonly.js';
import { lines, singleChunk } from '../core/stream.js';
import {
  ONE,
  SIX,
  ZERO,
} from '../core/numbers.js';
import { readInput, type TextLine } from '../core/text-tool.js';
import {
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { decodeSchema } from '../core/json-schema.js';
import { mk } from '../core/marker.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type InputSchemaSpec = `
all:b?
paths:s[]?
separator:s?
start:i?
width:i?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7ImFsbCI6eyJkZXNjcmlw
  dGlvbiI6Ik51bWJlciBibGFuayBsaW5lcyB0b28gKGAtYmFgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJwYXRocyI6eyJkZXNjcmlw
  dGlvbiI6IkZpbGVzIHRvIHJlYWQuIE9taXQgdG8gcmVhZCBzdGRpbi4iLCJ0eXBlIjoiYXJyYXkiLCJpdGVtcyI6eyJtaW5MZW5n
  dGgiOjEsInR5cGUiOiJzdHJpbmcifX0sInNlcGFyYXRvciI6eyJkZXNjcmlwdGlvbiI6Ik51bWJlciBzZXBhcmF0b3IgKGAtc2Ap
  LiBEZWZhdWx0OiB0YWIuIiwidHlwZSI6InN0cmluZyJ9LCJzdGFydCI6eyJtaW5pbXVtIjoxLCJkZXNjcmlwdGlvbiI6IkZpcnN0
  IGxpbmUgbnVtYmVyIChgLXZgKS4gRGVmYXVsdDogMS4iLCJ0eXBlIjoiaW50ZWdlciJ9LCJ3aWR0aCI6eyJtaW5pbXVtIjoxLCJt
  YXhpbXVtIjoyMCwiZGVzY3JpcHRpb24iOiJOdW1iZXIgd2lkdGggKGAtd2ApLiBEZWZhdWx0OiA2LiIsInR5cGUiOiJpbnRlZ2Vy
  In19fQ==
`);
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
  return mk(prefix + line.text + (line.newline ? '\n' : ''), /mpx/u);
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
const NL_META: string = `
  eyJkZXNjcmlwdGlvbiI6Ik51bWJlciBsaW5lcyBvZiBmaWxlcyBvciBzdGRpbiAoYC1iYWAsIGAtdmAsIGAtd2AsIGAtc2ApLiIs
  Im11dGF0ZXMiOmZhbHNlLCJuYW1lIjoibmwiLCJwaXBlYWJsZSI6InNvdXJjZSJ9
`;
export const nlTool: ToolSpec<InputSchemaInput> = toolSpec<InputSchemaInput>(NL_META, [
  inputSchema,
  async (ctx, input, io): Extract<ToolPromise, unknown> => {
    const { data } = await readInput(ctx, { input, io });
    const result: NumberedText = await numberLines(data, input);
    return textResult(result.text, { lines: result.count });
  },
]);
