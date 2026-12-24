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
{"additionalProperties":false,"type":"object","properties":{"bytes":{"description":"Byte list (\`-b\`).",\
"type":"string"},"characters":{"description":"Character list (\`-c\`).","type":"string"},\
"complement":{"description":"Select the complement (\`--complement\`).","type":"boolean"},\
"delimiter":{"description":"Input field delimiter (\`-d\`). Default: tab.","type":"string"},\
"fields":{"description":"Field list, e.g. 1,3-5 (\`-f\`).","type":"string"},\
"onlyDelimited":{"description":"Print lines without the delimiter unchanged (\`-s\`).","type":"boolean"},\
"outputDelimiter":{"description":"Output field delimiter (\`--output-delimiter\`).","type":"string"},\
"paths":{"description":"Files to read. Omit to read stdin.","type":"array","items":{"minLength":1,\
"type":"string"}}}}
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
{"description":"Select fields, characters or bytes with Linux \`cut\` semantics (\`-f\`, \`-c\`, \`-b\`, \
\`-d\`, \`--complement\`, \`--output-delimiter\`, \`-s\`).","mutates":false,"name":"cut",\
"pipeable":"filter"}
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
