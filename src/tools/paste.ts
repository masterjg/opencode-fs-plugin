import {
  blockResult,
  boolField,
  closedObject,
  defineTool,
  pathsField,
  textField,
} from '../core/text-tool.js';
import { collect, inputStream } from '../core/stream.js';
import { type InputTarget, resolveReadTargets } from '../core/targets.js';
import type { IO, RunContext } from '../core/types.js';
import { ONE, ZERO } from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import { mapLimit } from '../core/parallel.js';
import { NO_VALUE } from '../core/absent.js';
import { splitLines } from '../core/format.js';

const inputSchema = closedObject({
  delimiters: textField('Delimiter cycle. Default: tab.'),
  paths: pathsField('Input files. Omit to read stdin.'),
  serial: boolField('Paste one file at a time (`-s`).'),
});

/**
 * Reads the input tables from stdin or the resolved targets.
 *
 * @param ctx - Run context. @param targets - Resolved targets. @param io - IO streams.
 * @returns Split tables in input order.
 */
const readTables = async function readTables(
  ctx: DeepReadonly<RunContext>,
  targets: DeepReadonly<InputTarget[]>,
  io: DeepReadonly<IO>,
): Promise<string[][]> {
  if (targets.length === ZERO) {
    const data: Buffer = await collect(inputStream([], io.stdin));
    return [splitLines(data.toString('utf8'))];
  }
  return await mapLimit(
    targets.map((target: DeepReadonly<InputTarget>): string => target.full),
    ctx.concurrency,
    async (full: string): Promise<string[]> => {
      const data: Buffer = await collect(inputStream([full], NO_VALUE));
      return splitLines(data.toString('utf8'));
    },
    ctx.signal,
  );
};

/**
 * Selects one delimiter by its position in the cycle.
 *
 * @param delimiters - Delimiter cycle. @param index - Zero-based column index. @returns The delimiter character.
 */
const delimiterAt = function delimiterAt(delimiters: string, index: number): string {
  return delimiters.charAt(index % delimiters.length);
};

/**
 * Joins one table into a single row, inserting delimiters between fields.
 *
 * @param fields - Fields of the current row. @param delimiters - Cycling output delimiters.
 * @returns One joined paste row.
 */
const joinRow = function joinRow(fields: DeepReadonly<string[]>, delimiters: string): string {
  const last: number = fields.length - ONE;
  return fields
    .map((field: string, column: number): string => {
      const separator: string = column === last ? '' : delimiterAt(delimiters, column);
      return `${field}${separator}`;
    })
    .join('');
};

/**
 * Joins the tables as serial rows or as merged columns.
 *
 * @param tables - Input tables. @param delimiters - Delimiter cycle.
 * @param serial - Whether each table becomes one row. @returns Output rows.
 */
const pasteRows = function pasteRows(tables: DeepReadonly<string[][]>, delimiters: string, serial: boolean): string[] {
  if (serial) {
    return tables
      .filter((table: DeepReadonly<string[]>): boolean => table.length > ZERO)
      .map((table: DeepReadonly<string[]>): string => joinRow(table, delimiters));
  }
  const height: number = Math.max(ZERO, ...tables.map((table: DeepReadonly<string[]>): number => table.length));
  return Array.from({ length: height }, (...args: DeepReadonly<[unknown, number]>): string => {
    const cells: string[] = tables.map((table: DeepReadonly<string[]>): string => table[args[ONE]] ?? '');
    return joinRow(cells, delimiters);
  });
};
export const pasteTool = defineTool(
  'source',
  'paste',
  'Merge input files line by line with a delimiter cycle (`-d`, `-s`).',
  inputSchema,
  async (ctx, input, io) => {
    const targets: InputTarget[] = await resolveReadTargets(ctx, input.paths ?? []);
    const tables: string[][] = await readTables(
      ctx,
      targets,
      io,
    );
    const delimiters: string
      = typeof input.delimiters === 'undefined' || input.delimiters.length === ZERO ? '\t' : input.delimiters;
    const rows: string[] = pasteRows(
      tables,
      delimiters,
      input.serial ?? false,
    );
    return blockResult(rows, { rows: rows.length });
  },
);
