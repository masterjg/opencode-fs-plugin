import { complement, expandSet } from './tr-sets.js';
import {
  mapLines,
  newlineResult,
  readInputLines,
  type TextLine,
} from '../core/text-tool.js';
import { ONE, ZERO } from '../core/numbers.js';
import type { ToolPromise, ToolSpec } from '../core/types.js';
import { codePoints } from '../core/format.js';
import { decodeSchema } from '../core/json-schema.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type InputSchemaSpec = `
complement:b?
delete:b?
paths:s[]?
set1:s
set2:s?
squeeze:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJyZXF1aXJlZCI6WyJzZXQxIl0sInByb3BlcnRp
  ZXMiOnsiY29tcGxlbWVudCI6eyJkZXNjcmlwdGlvbiI6IlVzZSB0aGUgY29tcGxlbWVudCBvZiBzZXQxIChgLWNgKS4iLCJ0eXBl
  IjoiYm9vbGVhbiJ9LCJkZWxldGUiOnsiZGVzY3JpcHRpb24iOiJEZWxldGUgY2hhcmFjdGVycyBpbiBzZXQxIChgLWRgKS4iLCJ0
  eXBlIjoiYm9vbGVhbiJ9LCJwYXRocyI6eyJkZXNjcmlwdGlvbiI6IkZpbGVzIHRvIHJlYWQuIE9taXQgdG8gcmVhZCBzdGRpbi4i
  LCJ0eXBlIjoiYXJyYXkiLCJpdGVtcyI6eyJtaW5MZW5ndGgiOjEsInR5cGUiOiJzdHJpbmcifX0sInNldDEiOnsiZGVzY3JpcHRp
  b24iOiJTb3VyY2UgY2hhcmFjdGVyIHNldC4iLCJ0eXBlIjoic3RyaW5nIn0sInNldDIiOnsiZGVzY3JpcHRpb24iOiJSZXBsYWNl
  bWVudCBjaGFyYWN0ZXIgc2V0LiIsInR5cGUiOiJzdHJpbmcifSwic3F1ZWV6ZSI6eyJkZXNjcmlwdGlvbiI6IlNxdWVlemUgcmVw
  ZWF0ZWQgY2hhcmFjdGVycyAoYC1zYCkuIiwidHlwZSI6ImJvb2xlYW4ifX19
`);
interface TranslateOptions {
  delete: boolean;
  squeeze: boolean;
}
const mapChar = (char: string, source: Ro<string[]>, replacement: Ro<string[]>): string => {
  const index: number = source.indexOf(char);
  if (index < ZERO) {
    return char;
  }
  const mapped: string | undefined = replacement[Math.min(index, replacement.length - ONE)];
  return mapped ?? char;
};
const translateLine = (
  text: string,
  source: Ro<string[]>,
  replacement: Ro<string[]>,
  options: Ro<TranslateOptions>,
): string => {
  let output: string = '';
  let previous: string = '';
  for (const char of codePoints(text)) {
    if (options.delete) {
      if (source.includes(char)) {
        continue;
      }
      output += char;
      continue;
    }
    const mapped: string = mapChar(
      char,
      source,
      replacement,
    );
    if (options.squeeze && mapped === previous && source.includes(char)) {
      continue;
    }
    output += mapped;
    previous = mapped;
  }
  return output;
};
const TR_META: string = `
  eyJkZXNjcmlwdGlvbiI6IlRyYW5zbGF0ZSBvciBkZWxldGUgY2hhcmFjdGVycyB3aXRoIExpbnV4IGB0cmAgc2VtYW50aWNzIChg
  LWRgLCBgLXNgLCBgLWNgKSBhbmQgc2ltcGxlIHJhbmdlcy9jbGFzc2VzLiIsIm11dGF0ZXMiOmZhbHNlLCJuYW1lIjoidHIiLCJw
  aXBlYWJsZSI6ImZpbHRlciJ9
`;
export const trTool: ToolSpec<InputSchemaInput> = toolSpec<InputSchemaInput>(TR_META, [
  inputSchema,
  async (ctx, input, io): ToolPromise => {
    const source: string[] = input.complement ?? false ? complement(expandSet(input.set1)) : expandSet(input.set1);
    const replacement: string[] = typeof input.set2 === 'undefined' ? [] : expandSet(input.set2);
    const options: TranslateOptions = { delete: input.delete ?? false, squeeze: input.squeeze ?? false };
    const { stream } = await readInputLines(ctx, { input, io });
    const rows: string[] = await mapLines(stream, (line: TextLine): string => translateLine(
      line.text,
      source,
      replacement,
      options,
    ));
    return newlineResult(rows);
  },
]);
