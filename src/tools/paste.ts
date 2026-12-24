import { collect, inputStream } from '../core/stream.js';
import type {
  Ctx,
  IO,
  ToolPromise,
  ToolSpec,
} from '../core/types.js';
import { type InputTarget, resolveReadTargets } from '../core/targets.js';
import { ONE, ZERO } from '../core/numbers.js';
import { blockResult } from '../core/text-tool.js';
import { decodeSchema } from '../core/json-schema.js';
import { mapLimit } from '../core/parallel.js';
import { NO_VALUE } from '../core/absent.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { splitLines } from '../core/format.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type InputSchemaSpec = `
delimiters:s?
paths:s[]?
serial:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7ImRlbGltaXRlcnMiOnsi
  ZGVzY3JpcHRpb24iOiJEZWxpbWl0ZXIgY3ljbGUuIERlZmF1bHQ6IHRhYi4iLCJ0eXBlIjoic3RyaW5nIn0sInBhdGhzIjp7ImRl
  c2NyaXB0aW9uIjoiSW5wdXQgZmlsZXMuIE9taXQgdG8gcmVhZCBzdGRpbi4iLCJ0eXBlIjoiYXJyYXkiLCJpdGVtcyI6eyJtaW5M
  ZW5ndGgiOjEsInR5cGUiOiJzdHJpbmcifX0sInNlcmlhbCI6eyJkZXNjcmlwdGlvbiI6IlBhc3RlIG9uZSBmaWxlIGF0IGEgdGlt
  ZSAoYC1zYCkuIiwidHlwZSI6ImJvb2xlYW4ifX19
`);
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
const PASTE_META: string = `
  eyJkZXNjcmlwdGlvbiI6Ik1lcmdlIGlucHV0IGZpbGVzIGxpbmUgYnkgbGluZSB3aXRoIGEgZGVsaW1pdGVyIGN5Y2xlIChgLWRg
  LCBgLXNgKS4iLCJtdXRhdGVzIjpmYWxzZSwibmFtZSI6InBhc3RlIiwicGlwZWFibGUiOiJzb3VyY2UifQ==
`;
export const pasteTool: ToolSpec<InputSchemaInput> = toolSpec<InputSchemaInput>(PASTE_META, [
  inputSchema,
  async (ctx, input, io): ToolPromise => {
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
]);
