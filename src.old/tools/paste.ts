import { collect, inputStream } from '../core/stream.js';
import type {
  Ctx,
  IO,
  ToolPromise,
  ToolSpec,
} from '../core/types.js';
import { type InputTarget, resolveReadTargets } from '../core/targets.js';
import { ONE, ZERO } from '../core/numbers.js';
import {
  schemaArray,
  schemaBoolean,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { blockResult } from '../core/text-tool.js';
import { mapLimit } from '../core/parallel.js';
import { NO_VALUE } from '../core/absent.js';
import type { Ro } from '../core/readonly.js';
import { sourceTool } from '../core/tool-spec.js';
import { splitLines } from '../core/format.js';
import type { Static } from '@sinclair/typebox';

type InputSchemaInput = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    delimiters: schemaOptional(schemaString({ description: 'Delimiter cycle. Default: tab.' })),
    paths: schemaOptional(
      schemaArray(schemaString({ minLength: ONE }), { description: 'Input files. Omit to read stdin.' }),
    ),
    serial: schemaOptional(schemaBoolean({ description: 'Paste one file at a time (`-s`).' })),
  },
  { additionalProperties: false },
);
const readTables = async function readTables(ctx: Ctx, targets: Ro<InputTarget[]>, io: Ro<IO>): Promise<string[][]> {
  if (targets.length === ZERO) {
    const data: Buffer = await collect(inputStream([], io.stdin));
    return [splitLines(data.toString('utf8'))];
  }
  return await mapLimit(
    targets.map((target: Ro<InputTarget>): string => target.full),
    ctx.concurrency,
    async (full: string): Promise<string[]> => {
      const data: Buffer = await collect(inputStream([full], NO_VALUE));
      return splitLines(data.toString('utf8'));
    },
    ctx.signal,
  );
};
const delimiterAt = function delimiterAt(delimiters: string, index: number): string {
  return delimiters.charAt(index % delimiters.length);
};
const joinRow = function joinRow(fields: Ro<string[]>, delimiters: string): string {
  const last: number = fields.length - ONE;
  return fields
    .map((field: string, column: number): string => {
      const separator: string = column === last ? '' : delimiterAt(delimiters, column);
      return `${field}${separator}`;
    })
    .join('');
};
const pasteRows = function pasteRows(tables: Ro<string[][]>, delimiters: string, serial: boolean): string[] {
  if (serial) {
    return tables
      .filter((table: Ro<string[]>): boolean => table.length > ZERO)
      .map((table: Ro<string[]>): string => joinRow(table, delimiters));
  }
  const height: number = Math.max(ZERO, ...tables.map((table: Ro<string[]>): number => table.length));
  return Array.from({ length: height }, (...args: Ro<[unknown, number]>): string => {
    const cells: string[] = tables.map((table: Ro<string[]>): string => table[args[ONE]] ?? '');
    return joinRow(cells, delimiters);
  });
};
const runPaste = async (ctx: Ctx, input: Ro<InputSchemaInput>, io: Ro<IO>): ToolPromise => {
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
};
export const pasteTool: ToolSpec<InputSchemaInput> = sourceTool<InputSchemaInput>(
  'paste',
  'Merge input files line by line with a delimiter cycle (`-d`, `-s`).',
  [inputSchema, runPaste],
);
