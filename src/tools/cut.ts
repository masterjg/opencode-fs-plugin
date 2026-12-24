import {
  mapLines,
  newlineResult,
  readInputLines,
  type TextLine,
} from '../core/text-tool.js';
import { parseRanges, unitsOf } from './cut-ranges.js';
import {
  schemaBoolean,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import type { ToolPromise, ToolSpec } from '../core/types.js';
import { filterTool } from '../core/tool-spec.js';
import { FsError } from '../core/errors.js';
import { ONE } from '../core/numbers.js';
import { READ_PATHS_FIELD } from '../core/schema-fields.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';

type InputSchemaInput = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    bytes: schemaOptional(schemaString({ description: 'Byte list (`-b`).' })),
    characters: schemaOptional(schemaString({ description: 'Character list (`-c`).' })),
    complement: schemaOptional(schemaBoolean({ description: 'Select the complement (`--complement`).' })),
    delimiter: schemaOptional(schemaString({ description: 'Input field delimiter (`-d`). Default: tab.' })),
    fields: schemaOptional(schemaString({ description: 'Field list, e.g. 1,3-5 (`-f`).' })),
    onlyDelimited: schemaOptional(
      schemaBoolean({ description: 'Print lines without the delimiter unchanged (`-s`).' }),
    ),
    outputDelimiter: schemaOptional(
      schemaString({ description: 'Output field delimiter (`--output-delimiter`).' }),
    ),
    paths: READ_PATHS_FIELD,
  },
  { additionalProperties: false },
);
type CutMode = 'fields' | 'chars' | 'bytes';
const selectMode = (input: Ro<InputSchemaInput>): { mode: CutMode; spec: string } => {
  if (typeof input.fields !== 'undefined') {
    return { mode: 'fields', spec: input.fields };
  }
  if (typeof input.characters !== 'undefined') {
    return { mode: 'chars', spec: input.characters };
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
export const cutTool: ToolSpec<InputSchemaInput> = filterTool<InputSchemaInput>(
  'cut',
  'Select fields, characters or bytes with Linux `cut` semantics (`-f`, `-c`, `-b`, `-d`, '
  + '`--complement`, `--output-delimiter`, `-s`).',
  [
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
  ],
);
