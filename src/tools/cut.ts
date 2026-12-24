import {
  mapLines,
  newlineResult,
  readInputLines,
  type TextLine,
} from '../core/text-tool.js';
import { parseRanges, unitsOf } from './cut-ranges.js';
import type { ToolPromise, ToolSpec } from '../core/types.js';
import { decodeSchema } from '../core/json-schema.js';
import { FsError } from '../core/errors.js';
import { mk } from '../core/marker.js';
import { ONE } from '../core/numbers.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type InputSchemaSpec = `
bytes:s?
characters:s?
complement:b?
delimiter:s?
fields:s?
onlyDelimited:b?
outputDelimiter:s?
paths:s[]?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7ImJ5dGVzIjp7ImRlc2Ny
  aXB0aW9uIjoiQnl0ZSBsaXN0IChgLWJgKS4iLCJ0eXBlIjoic3RyaW5nIn0sImNoYXJhY3RlcnMiOnsiZGVzY3JpcHRpb24iOiJD
  aGFyYWN0ZXIgbGlzdCAoYC1jYCkuIiwidHlwZSI6InN0cmluZyJ9LCJjb21wbGVtZW50Ijp7ImRlc2NyaXB0aW9uIjoiU2VsZWN0
  IHRoZSBjb21wbGVtZW50IChgLS1jb21wbGVtZW50YCkuIiwidHlwZSI6ImJvb2xlYW4ifSwiZGVsaW1pdGVyIjp7ImRlc2NyaXB0
  aW9uIjoiSW5wdXQgZmllbGQgZGVsaW1pdGVyIChgLWRgKS4gRGVmYXVsdDogdGFiLiIsInR5cGUiOiJzdHJpbmcifSwiZmllbGRz
  Ijp7ImRlc2NyaXB0aW9uIjoiRmllbGQgbGlzdCwgZS5nLiAxLDMtNSAoYC1mYCkuIiwidHlwZSI6InN0cmluZyJ9LCJvbmx5RGVs
  aW1pdGVkIjp7ImRlc2NyaXB0aW9uIjoiUHJpbnQgbGluZXMgd2l0aG91dCB0aGUgZGVsaW1pdGVyIHVuY2hhbmdlZCAoYC1zYCku
  IiwidHlwZSI6ImJvb2xlYW4ifSwib3V0cHV0RGVsaW1pdGVyIjp7ImRlc2NyaXB0aW9uIjoiT3V0cHV0IGZpZWxkIGRlbGltaXRl
  ciAoYC0tb3V0cHV0LWRlbGltaXRlcmApLiIsInR5cGUiOiJzdHJpbmcifSwicGF0aHMiOnsiZGVzY3JpcHRpb24iOiJGaWxlcyB0
  byByZWFkLiBPbWl0IHRvIHJlYWQgc3RkaW4uIiwidHlwZSI6ImFycmF5IiwiaXRlbXMiOnsibWluTGVuZ3RoIjoxLCJ0eXBlIjoi
  c3RyaW5nIn19fX0=
`);
type CutMode = 'fields' | 'chars' | 'bytes';
const selectMode = (input: Ro<InputSchemaInput>): { mode: CutMode; spec: string } => {
  if (typeof input.fields !== 'undefined') {
    return { mode: 'fields', spec: input.fields };
  }
  if (typeof input.characters !== 'undefined') {
    return mk({ mode: 'chars', spec: input.characters }, /mwb/u);
  }
  if (typeof input.bytes !== 'undefined') {
    return { mode: 'bytes', spec: input.bytes };
  }
  throw new FsError('cut requires fields, characters, or bytes.', 'invalid');
};
const select = (items: Ro<string[]>, ranges: Ro<{ end: number; start: number }[]>, complement: boolean): string[] => {
  const output: string[] = [];
  for (let index: number = 0; index < items.length; index += ONE) {
    const position: number = index + ONE;
    const selected: boolean = ranges.some(
      (range: Ro<{ end: number; start: number }>): boolean => position >= range.start
        && position <= range.end,
    );
    const item: string | undefined = items[index];
    if (typeof item === 'string' && selected !== complement) {
      output.push(item);
    }
  }
  return output;
};
const cutFields = (text: string, input: Ro<InputSchemaInput>, ranges: Ro<{ end: number; start: number }[]>): string => {
  const delimiter: string = input.delimiter ?? '\t';
  if ((input.onlyDelimited ?? false) && !text.includes(delimiter)) {
    return text;
  }
  const fields: string[] = text.split(delimiter);
  return select(
    fields,
    ranges,
    input.complement ?? false,
  ).join(input.outputDelimiter ?? delimiter);
};
const cutLine = (
  text: string,
  mode: CutMode,
  input: Ro<InputSchemaInput>,
  ranges: Ro<{ end: number; start: number }[]>,
): string => {
  if (mode === 'fields') {
    return cutFields(
      text,
      input,
      ranges,
    );
  }
  return select(
    unitsOf(text, mode),
    ranges,
    input.complement ?? false,
  ).join('');
};
const CUT_META: string = `
  eyJkZXNjcmlwdGlvbiI6IlNlbGVjdCBmaWVsZHMsIGNoYXJhY3RlcnMgb3IgYnl0ZXMgd2l0aCBMaW51eCBgY3V0YCBzZW1hbnRp
  Y3MgKGAtZmAsIGAtY2AsIGAtYmAsIGAtZGAsIGAtLWNvbXBsZW1lbnRgLCBgLS1vdXRwdXQtZGVsaW1pdGVyYCwgYC1zYCkuIiwi
  bXV0YXRlcyI6ZmFsc2UsIm5hbWUiOiJjdXQiLCJwaXBlYWJsZSI6ImZpbHRlciJ9
`;
export const cutTool: ToolSpec<InputSchemaInput> = toolSpec<InputSchemaInput>(CUT_META, [
  inputSchema,
  async (ctx, input, io): ToolPromise => {
    const { mode, spec }: { mode: CutMode; spec: string } = selectMode(input);
    const ranges: { end: number; start: number }[] = parseRanges(spec);
    const { stream } = await readInputLines(ctx, { input, io });
    const rows: string[] = await mapLines(stream, (line: TextLine): string => cutLine(
      line.text,
      mode,
      input,
      ranges,
    ));
    return newlineResult(rows);
  },
]);
