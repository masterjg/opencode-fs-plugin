import * as crypto from 'node:crypto';
import {
  type Ctx,
  type IO,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import {
  NEGATIVE_ONE,
  ONE,
  ZERO,
} from '../core/numbers.js';
import {
  schemaArray,
  schemaBoolean,
  schemaInteger,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { readInput } from '../core/text-tool.js';
import type { Ro } from '../core/readonly.js';
import { sourceTool } from '../core/tool-spec.js';
import type { Static } from '@sinclair/typebox';

type InputSchemaInput = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    headCount: schemaOptional(
      schemaInteger({ description: 'Print only this many lines (`-n`).', minimum: ONE }),
    ),
    paths: schemaOptional(
      schemaArray(schemaString({ minLength: ONE }), { description: 'Files to shuffle. Omit to read stdin.' }),
    ),
    zeroTerminated: schemaOptional(schemaBoolean({ description: 'NUL-separated records (`-z`).' })),
  },
  { additionalProperties: false },
);
const splitRecords = function splitRecords(text: string, delimiter: '\n' | '\0'): string[] {
  const rows: string[] = text.split(delimiter);
  if (rows.length !== ZERO && rows.at(NEGATIVE_ONE) === '') {
    rows.pop();
  }
  return rows.slice();
};
const shuffleRows = function shuffleRows(rows: Ro<string[]>): string[] {
  const shuffled: string[] = [...rows];
  for (let index: number = shuffled.length - ONE; index > ZERO; index -= ONE) {
    const swap: number = crypto.randomInt(index + ONE);
    const current: string = String(shuffled[index]);
    const other: string = String(shuffled[swap]);
    shuffled[index] = other;
    shuffled[swap] = current;
  }
  return shuffled;
};
const runShuf = async (ctx: Ctx, input: Ro<InputSchemaInput>, io: Ro<IO>): ToolPromise => {
  const { data } = await readInput(ctx, { input, io });
  const delimiter: '\n' | '\0' = input.zeroTerminated ?? false ? '\0' : '\n';
  const rows: string[] = shuffleRows(splitRecords(data.toString('utf8'), delimiter));
  const result: string[] = typeof input.headCount === 'undefined' ? rows : rows.slice(ZERO, input.headCount);
  return textResult(result.length > ZERO ? `${result.join(delimiter)}${delimiter}` : '', { lines: result.length });
};
export const shufTool: ToolSpec<InputSchemaInput> = sourceTool<InputSchemaInput>(
  'shuf',
  'Shuffle lines or NUL-separated records from files or stdin (`-n`, `-z`).',
  [inputSchema, runShuf],
);
