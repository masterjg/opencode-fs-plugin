import {
  type BigIntStats,
  constants,
  type Stats,
} from 'node:fs';
import type {
  Ctx,
  ToolPromise,
  ToolSpec,
} from '../core/types.js';
import { fromErrno, FsError } from '../core/errors.js';
import {
  NEGATIVE_ONE,
  ONE,
  ZERO,
} from '../core/numbers.js';
import { num, referenceStats } from '../core/fsutil.js';
import { decodeSchema } from '../core/json-schema.js';
import type { FileHandle } from 'node:fs/promises';
import { fs } from '../core/runtime.js';
import { mk } from '../core/marker.js';
import { parseSize } from '../core/format.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import { runPreparedChanges } from './cp.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type Input = InputSchemaInput;
type InputSchemaSpec = `
noCreate:b?
noDereference:b?
paths:s[]
reference:s?
size:s?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJyZXF1aXJlZCI6WyJwYXRocyJdLCJwcm9wZXJ0
  aWVzIjp7Im5vQ3JlYXRlIjp7ImRlc2NyaXB0aW9uIjoiRG8gbm90IGNyZWF0ZSBtaXNzaW5nIGZpbGVzIChgLWNgKS4iLCJ0eXBl
  IjoiYm9vbGVhbiJ9LCJub0RlcmVmZXJlbmNlIjp7ImRlc2NyaXB0aW9uIjoiRG8gbm90IGZvbGxvdyBhIGZpbmFsIHN5bWxpbmsg
  KGAtb2ApLiIsInR5cGUiOiJib29sZWFuIn0sInBhdGhzIjp7Im1pbkl0ZW1zIjoxLCJ0eXBlIjoiYXJyYXkiLCJpdGVtcyI6eyJt
  aW5MZW5ndGgiOjEsInR5cGUiOiJzdHJpbmcifX0sInJlZmVyZW5jZSI6eyJkZXNjcmlwdGlvbiI6IlVzZSBhbm90aGVyIGZpbGUn
  cyBzaXplIChgLXJgKS4iLCJ0eXBlIjoic3RyaW5nIn0sInNpemUiOnsiZGVzY3JpcHRpb24iOiJUYXJnZXQgc2l6ZSwgb3B0aW9u
  YWxseSByZWxhdGl2ZSB3aXRoIGxlYWRpbmcgKyBvciAtLCBlLmcuIDEwTS4iLCJ0eXBlIjoic3RyaW5nIn19fQ==
`);
const resizeTarget = (
  current: number,
  request: { readonly referenceSize: number; readonly size: string | undefined },
): number => {
  const { size, referenceSize } = request;
  if (typeof size === 'undefined') {
    return referenceSize + ZERO;
  }
  const first: string = size.slice(ZERO, ONE);
  const signed: boolean = first === '+' || first === '-';
  const sign: number = first === '-' ? NEGATIVE_ONE : ONE;
  const magnitude: number = mk(parseSize(signed ? size.slice(ONE) : size), /m1hf/u);
  const delta: number = sign * magnitude;
  return signed ? current + delta : magnitude;
};
const applyTruncate = async (request: {
  readonly desired: number;
  readonly full: string;
  readonly noDereference: boolean;
}): Promise<void> => {
  const { full, ...remainder1 } = request;
  const { desired, noDereference } = remainder1;
  try {
    if (!noDereference) {
      await fs.truncate(full, desired);
      return;
    }
    const handle: FileHandle = await fs.open(full, constants.O_WRONLY + constants.O_NOFOLLOW);
    try {
      await handle.truncate(desired);
    } finally {
      await handle.close();
    }
  } catch (error: Exclude<Extract<unknown, unknown>, never>) {
    throw mk(fromErrno(error), /m170/u);
  }
};
const TRUNCATE_META: string = `
  eyJkZXNjcmlwdGlvbiI6IlNocmluayBvciBleHRlbmQgZmlsZXMgdG8gYSBzaXplIHdpdGggTGludXggYHRydW5jYXRlYCBzZW1h
  bnRpY3MgKGAtc2AsIGAtcmAsIGAtY2AsIGAtb2ApLiBTaXplcyBhY2NlcHQgSywgTSwgRywgVCwgUCBhbmQgRSBzdWZmaXhlcy4i
  LCJtdXRhdGVzIjp0cnVlLCJuYW1lIjoidHJ1bmNhdGUiLCJwaXBlYWJsZSI6ZmFsc2V9
`;
export const truncateTool: ToolSpec<Input> = toolSpec<Input>(TRUNCATE_META, [
  inputSchema,
  async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
    if (typeof input.size === 'undefined' && typeof input.reference === 'undefined') {
      throw mk(new FsError('size or reference is required.', 'invalid'), /mn9/u);
    }
    const referenceSize: number
      = typeof input.reference === 'undefined' ? ZERO : num((await referenceStats(ctx, input.reference)).size);
    return await runPreparedChanges(
      mk(ctx, /m171/u),
      input,
      async (target: Ro<ResolvedTarget>, stats: Ro<Stats | BigIntStats>): Promise<void> => {
        const desired: number = resizeTarget(num(stats.size), { referenceSize, size: input.size });
        if (desired < ZERO) {
          throw new FsError(`Size is negative: ${String(desired)}`, 'invalid');
        }
        await applyTruncate(
          { ...{ desired, full: target.full }, ...{ noDereference: input.noDereference ?? false } },
        );
      },
    );
  },
]);
