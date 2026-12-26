import { complement, expandSet } from './tr-sets.js';
import {
  mapLines,
  newlineResult,
  readInputLines,
  type TextLine,
} from '../core/text-tool.js';
import { ONE, ZERO } from '../core/numbers.js';
import {
  schemaArray,
  schemaBoolean,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import type { ToolPromise, ToolSpec } from '../core/types.js';
import { codePoints } from '../core/format.js';
import { filterTool } from '../core/tool-spec.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';

type InputSchemaInput = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    complement: schemaOptional(schemaBoolean({ description: 'Use the complement of set1 (`-c`).' })),
    delete: schemaOptional(schemaBoolean({ description: 'Delete characters in set1 (`-d`).' })),
    paths: schemaOptional(
      schemaArray(schemaString({ minLength: ONE }), { description: 'Files to read. Omit to read stdin.' }),
    ),
    set1: schemaString({ description: 'Source character set.' }),
    set2: schemaOptional(schemaString({ description: 'Replacement character set.' })),
    squeeze: schemaOptional(schemaBoolean({ description: 'Squeeze repeated characters (`-s`).' })),
  },
  { additionalProperties: false },
);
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
export const trTool: ToolSpec<InputSchemaInput> = filterTool<InputSchemaInput>(
  'tr',
  'Translate or delete characters with Linux `tr` semantics (`-d`, `-s`, `-c`) and simple '
  + 'ranges/classes.',
  [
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
  ],
);
