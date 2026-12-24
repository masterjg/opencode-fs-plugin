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
{"additionalProperties":false,"type":"object","required":["set1"],\
"properties":{"complement":{"description":"Use the complement of set1 (\`-c\`).","type":"boolean"},\
"delete":{"description":"Delete characters in set1 (\`-d\`).","type":"boolean"},\
"paths":{"description":"Files to read. Omit to read stdin.","type":"array","items":{"minLength":1,\
"type":"string"}},"set1":{"description":"Source character set.","type":"string"},\
"set2":{"description":"Replacement character set.","type":"string"},"squeeze":{"description":"Squeeze \
repeated characters (\`-s\`).","type":"boolean"}}}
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
{"description":"Translate or delete characters with Linux \`tr\` semantics (\`-d\`, \`-s\`, \`-c\`) and \
simple ranges/classes.","mutates":false,"name":"tr","pipeable":"filter"}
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
