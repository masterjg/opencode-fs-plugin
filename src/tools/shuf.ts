import * as crypto from 'node:crypto';
import {
  boolField,
  closedObject,
  defineTool,
  intField,
  pathsField,
  readInput,
} from '../core/text-tool.js';
import {
  NEGATIVE_ONE,
  ONE,
  ZERO,
} from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import { textResult } from '../core/types.js';

const inputSchema = closedObject({
  headCount: intField('Print only this many lines (`-n`).', ONE),
  paths: pathsField('Files to shuffle. Omit to read stdin.'),
  zeroTerminated: boolField('NUL-separated records (`-z`).'),
});

/**
 * Splits records on the delimiter and drops the trailing empty record.
 *
 * @param text - Input text.
 * @param delimiter - Record delimiter.
 * @returns The records.
 */
const splitRecords = function splitRecords(text: string, delimiter: '\n' | '\0'): string[] {
  const rows: string[] = text.split(delimiter);
  if (rows.at(NEGATIVE_ONE) === '') {
    rows.pop();
  }
  return rows;
};

/**
 * Returns a shuffled copy of the records using Fisher-Yates.
 *
 * @param rows - Records to shuffle.
 * @returns Shuffled records.
 */
const shuffleRows = function shuffleRows(rows: DeepReadonly<string[]>): string[] {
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
export const shufTool = defineTool(
  'source',
  'shuf',
  'Shuffle lines or NUL-separated records from files or stdin (`-n`, `-z`).',
  inputSchema,
  async (ctx, input, io) => {
    const { data } = await readInput(
      ctx,
      input.paths ?? [],
      io.stdin,
    );
    const delimiter: '\n' | '\0' = input.zeroTerminated ?? false ? '\0' : '\n';
    const rows: string[] = shuffleRows(splitRecords(data.toString('utf8'), delimiter));
    const result: string[] = typeof input.headCount === 'undefined' ? rows : rows.slice(ZERO, input.headCount);
    return textResult(result.length > ZERO ? `${result.join(delimiter)}${delimiter}` : '', { lines: result.length });
  },
);
