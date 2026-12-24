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
import {
  schemaArray,
  schemaBoolean,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import type { FileHandle } from 'node:fs/promises';
import { fs } from '../core/runtime.js';
import { mutatingTool } from '../core/tool-spec.js';
import { parseSize } from '../core/format.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import { runPreparedChanges } from './cp.js';
import type { Static } from '@sinclair/typebox';

type Input = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    noCreate: schemaOptional(schemaBoolean({ description: 'Do not create missing files (`-c`).' })),
    noDereference: schemaOptional(schemaBoolean({ description: 'Do not follow a final symlink (`-o`).' })),
    paths: schemaArray(schemaString({ minLength: ONE }), { minItems: ONE }),
    reference: schemaOptional(schemaString({ description: 'Use another file\'s size (`-r`).' })),
    size: schemaOptional(
      schemaString({ description: 'Target size, optionally relative with leading + or -, e.g. 10M.' }),
    ),
  },
  { additionalProperties: false },
);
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
  const magnitude: number = parseSize(signed ? size.slice(ONE) : size);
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
  } catch (error: unknown) {
    throw fromErrno(error);
  }
};
export const truncateTool: ToolSpec<Input> = mutatingTool<Input>(
  'truncate',
  'Shrink or extend files to a size with Linux `truncate` semantics (`-s`, `-r`, `-c`, `-o`). Sizes '
  + 'accept K, M, G, T, P and E suffixes.',
  [
    inputSchema,
    async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
      if (typeof input.size === 'undefined' && typeof input.reference === 'undefined') {
        throw new FsError('size or reference is required.', 'invalid');
      }
      const referenceSize: number
        = typeof input.reference === 'undefined' ? ZERO : num((await referenceStats(ctx, input.reference)).size);
      const apply = async (target: Ro<ResolvedTarget>, stats: Ro<Stats | BigIntStats>): Promise<void> => {
        const desired: number = resizeTarget(num(stats.size), { referenceSize, size: input.size });
        if (desired < ZERO) {
          throw new FsError(`Size is negative: ${String(desired)}`, 'invalid');
        }
        await applyTruncate(
          { ...{ desired, full: target.full }, ...{ noDereference: input.noDereference ?? false } },
        );
      };
      return await runPreparedChanges(
        ctx,
        input,
        apply,
      );
    },
  ],
);
