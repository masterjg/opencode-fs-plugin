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
{"additionalProperties":false,"type":"object","required":["paths"],\
"properties":{"noCreate":{"description":"Do not create missing files (\`-c\`).","type":"boolean"},\
"noDereference":{"description":"Do not follow a final symlink (\`-o\`).","type":"boolean"},\
"paths":{"minItems":1,"type":"array","items":{"minLength":1,"type":"string"}},\
"reference":{"description":"Use another file's size (\`-r\`).","type":"string"},\
"size":{"description":"Target size, optionally relative with leading + or -, e.g. 10M.","type":"string"}}}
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
{"description":"Shrink or extend files to a size with Linux \`truncate\` semantics (\`-s\`, \`-r\`, \
\`-c\`, \`-o\`). Sizes accept K, M, G, T, P and E suffixes.","mutates":true,"name":"truncate",\
"pipeable":false}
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
