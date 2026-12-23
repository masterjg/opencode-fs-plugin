import {
  type BigIntStats,
  constants,
  type Stats,
} from 'node:fs';
import {
  changedPaths,
  closedObject,
  flagField,
  mutationTool,
  stringField,
  withPreparedTarget,
} from './cp.js';
import { fromErrno, FsError } from '../core/errors.js';
import {
  NEGATIVE_ONE,
  ONE,
  ZERO,
} from '../core/numbers.js';
import { num, referenceStats } from '../core/fsutil.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type {
  Static,
  TArray,
  TBoolean,
  TObject,
  TOptional,
  TString,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import type { FileHandle } from 'node:fs/promises';
import { fs } from '../core/runtime.js';
import { parseSize } from '../core/format.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { typebox } from '../core/typebox.js';
type Input = Static<typeof inputSchema>;
const inputSchema: TObject<{
  noCreate: TOptional<TBoolean>;
  noDereference: TOptional<TBoolean>;
  paths: TArray<TString>;
  reference: TOptional<TString>;
  size: TOptional<TString>;
}> = closedObject({
  noCreate: flagField('Do not create missing files (`-c`).'),
  noDereference: typebox.optional(
    typebox.boolean({
      description: 'Do not follow a final symlink (`-o`).',
    }),
  ),
  paths: typebox.array(typebox.string({ minLength: ONE }), { minItems: ONE }),
  reference: stringField("Use another file's size (`-r`)."),
  size: stringField('Target size, optionally relative with leading + or -, e.g. 10M.'),
});

/**
 * Computes the target size from an absolute or relative request.
 *
 * @param current - Current file size. @param request - Requested size and reference fallback.
 * @returns The target size in bytes.
 */
const resizeTarget = (
  current: number,
  request: { readonly referenceSize: number; readonly size: string | undefined },
): number => {
  const { size, referenceSize } = request;
  if (typeof size === 'undefined') {
    return referenceSize;
  }
  let sign: number = ZERO;
  if (size.startsWith('+')) {
    sign = ONE;
  } else if (size.startsWith('-')) {
    sign = NEGATIVE_ONE;
  }
  const amount: number = parseSize(sign === ZERO ? size : size.slice(ONE));
  const delta: number = sign * amount;
  return sign === ZERO ? amount : current + delta;
};

/**
 * Applies a size, optionally refusing to follow a final symlink.
 *
 * @param request - Resolved path, target size and no-follow switch. @returns Resolves once the size is applied.
 */
const applyTruncate = async (request: {
  readonly desired: number;
  readonly full: string;
  readonly noDereference: boolean;
}): Promise<void> => {
  const {
    full,
    desired,
    noDereference,
  } = request;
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
export const truncateTool: ToolSpec<Input> = mutationTool(
  'truncate',
  'Shrink or extend files to a size with Linux `truncate` semantics (`-s`, `-r`, `-c`, `-o`). '
  + 'Sizes accept K, M, G, T, P and E suffixes.',
  inputSchema,
  async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => {
    if (typeof input.size === 'undefined' && typeof input.reference === 'undefined') {
      throw new FsError('size or reference is required.', 'invalid');
    }
    const referenceSize: number
      = typeof input.reference === 'undefined' ? ZERO : num((await referenceStats(ctx, input.reference)).size);
    const changed: string[] = await changedPaths(
      input.paths,
      async (requested: string): Promise<boolean> => await withPreparedTarget(
        ctx,
        requested,
        input,
        async (target: DeepReadonly<ResolvedTarget>, stats: DeepReadonly<Stats | BigIntStats>): Promise<void> => {
          const desired: number = resizeTarget(num(stats.size), { referenceSize, size: input.size });
          if (desired < ZERO) {
            throw new FsError(`Size is negative: ${String(desired)}`, 'invalid');
          }
          await applyTruncate({
            desired,
            full: target.full,
            noDereference: input.noDereference ?? false,
          });
        },
      ),
    );
    return textResult('', { changed });
  },
);
