import type { BigIntStats, Stats } from 'node:fs';
import { boolField, textField } from '../core/text-tool.js';
import { fromErrno, FsError } from '../core/errors.js';
import { bitwiseAnd } from '../core/bitwise.js';
import type { DeepReadonly } from '../core/readonly.js';
import { fs } from '../core/runtime.js';
import { NO_VALUE } from '../core/absent.js';
import { num } from '../core/fsutil.js';
import { OCTAL_7777 } from '../core/numbers-base.js';
import { ONE } from '../core/numbers.js';
import { parseMode } from '../core/mode.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { RunContext } from '../core/types.js';
import type { Static } from '@sinclair/typebox';
import { typebox } from '../core/typebox.js';

export const inputSchema = typebox.object(
  {
    changes: boolField('Report only actual changes (`-c`).'),
    mode: textField('Octal or symbolic mode, e.g. 755 or u=rwx,go=rx.'),
    noDereference: boolField('Refuse to follow symlinks (`-h`).'),
    paths: typebox.array(typebox.string({ minLength: ONE }), { minItems: ONE }),
    recursive: boolField('Change modes recursively (`-R`).'),
    reference: textField("Use another file's mode (`--reference`)."),
    silent: boolField('Suppress most errors (`-f`).'),
    verbose: boolField('Report every changed path (`-v`).'),
  },
  { additionalProperties: false },
);
export type Input = Static<typeof inputSchema>;

export interface ModeTarget {
  readonly directory: boolean;
  readonly target: ResolvedTarget;
}

interface ModeChange {
  readonly ctx: DeepReadonly<RunContext>;
  readonly input: DeepReadonly<Input>;
  readonly referenceMode: number | undefined;
  readonly target: ResolvedTarget;
}

/**
 * Reads the mode bits of the `--reference` file, if one was requested.
 *
 * @param ctx - Run context.
 * @param input - Parsed chmod input.
 * @returns The reference mode, or undefined.
 */
export const referenceModeFor = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
): Promise<number | undefined> => {
  if (typeof input.reference === 'undefined') {
    return NO_VALUE;
  }
  const reference: ResolvedTarget = await ctx.sandbox.resolveFollow(input.reference);
  await ctx.permission.assert([{ boundary: ctx.sandbox.boundaryFor(reference.full, 'file'), target: reference }]);
  return bitwiseAnd(num((await ctx.sandbox.lstat(reference.full, input.reference)).mode), OCTAL_7777);
};

/**
 * Stats a target, following symlinks unless `-h` was requested.
 *
 * @param change - Mode change fields.
 * @returns The entry stats.
 */
const entryStats = async (change: DeepReadonly<ModeChange>): Promise<Stats | BigIntStats> => {
  const {
    ctx,
    target,
    input,
  } = change;
  if (input.noDereference ?? false) {
    return await ctx.sandbox.lstat(target.full, target.requested);
  }
  return await ctx.sandbox.stat(target.full, target.requested);
};

/**
 * Applies the mode, swallowing the error when `-f` was requested.
 *
 * @param full - Resolved target path.
 * @param mode - Mode bits to apply.
 * @param silent - Whether errors are suppressed.
 * @returns Resolves once the call settles.
 */
const chmodQuietly = async (full: string, mode: number, silent: boolean): Promise<void> => {
  try {
    await fs.chmod(full, mode);
  } catch (error: unknown) {
    if (silent) {
      return;
    }
    throw fromErrno(error);
  }
};

/**
 * Applies one mode change to a resolved target.
 *
 * @param change - Mode change fields.
 * @param stats - Target stats.
 * @returns Nothing.
 */
const assertModeTarget = function assertModeTarget(
  change: DeepReadonly<ModeChange>,
  stats: DeepReadonly<Stats | BigIntStats>,
): void {
  if ((change.input.noDereference ?? false) && stats.isSymbolicLink()) {
    throw new FsError(
      `"${change.target.requested}" is a symlink; -h is not supported on this platform.`,
      'unsupported',
    );
  }
};

/**
 * Computes the next mode for a target.
 *
 * @param change - Mode change fields.
 * @param stats - Target stats.
 * @returns The requested mode bits.
 */
const nextModeFor = (change: DeepReadonly<ModeChange>, stats: DeepReadonly<Stats | BigIntStats>): number => {
  if (typeof change.referenceMode !== 'undefined') {
    return change.referenceMode;
  }
  return parseMode(
    String(change.input.mode),
    bitwiseAnd(num(stats.mode), OCTAL_7777),
    stats.isDirectory(),
  );
};

/**
 * Reports whether a change-only call can skip this target.
 *
 * @param change - Mode change fields.
 * @param stats - Target stats.
 * @param nextMode - Requested mode bits.
 * @returns True when the mode is already unchanged.
 */
const modeUnchanged = (
  change: DeepReadonly<ModeChange>,
  stats: DeepReadonly<Stats | BigIntStats>,
  nextMode: number,
): boolean => (change.input.changes ?? false) && bitwiseAnd(num(stats.mode), OCTAL_7777) === nextMode;

/**
 * Applies one mode change to a resolved target.
 *
 * @param change - Mode change fields.
 * @returns True when the mode was changed.
 */
export const applyMode = async (change: DeepReadonly<ModeChange>): Promise<boolean> => {
  const stats: Stats | BigIntStats = await entryStats(change);
  assertModeTarget(change, stats);
  const nextMode: number = nextModeFor(change, stats);
  if (modeUnchanged(
    change,
    stats,
    nextMode,
  )) {
    return false;
  }
  await chmodQuietly(
    change.target.full,
    nextMode,
    change.input.silent ?? false,
  );
  return true;
};
