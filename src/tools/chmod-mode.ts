import type { BigIntStats, Stats } from 'node:fs';
import { fromErrno, FsError } from '../core/errors.js';
import {
  schemaArray,
  schemaBoolean,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { bitwiseAnd } from '../core/bitwise.js';
import type { Ctx } from '../core/types.js';
import { fs } from '../core/runtime.js';
import { NO_VALUE } from '../core/absent.js';
import { num } from '../core/fsutil.js';
import { OCTAL_7777 } from '../core/numbers-base.js';
import { ONE } from '../core/numbers.js';
import { parseMode } from '../core/mode.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';

export type Input = Static<typeof inputSchema>;
export const inputSchema = schemaObject(
  {
    changes: schemaOptional(schemaBoolean({ description: 'Report only actual changes (`-c`).' })),
    mode: schemaOptional(schemaString({ description: 'Octal or symbolic mode, e.g. 755 or u=rwx,go=rx.' })),
    noDereference: schemaOptional(schemaBoolean({ description: 'Refuse to follow symlinks (`-h`).' })),
    paths: schemaArray(schemaString({ minLength: ONE }), { minItems: ONE }),
    recursive: schemaOptional(schemaBoolean({ description: 'Change modes recursively (`-R`).' })),
    reference: schemaOptional(schemaString({ description: 'Use another file\'s mode (`--reference`).' })),
    silent: schemaOptional(schemaBoolean({ description: 'Suppress most errors (`-f`).' })),
    verbose: schemaOptional(schemaBoolean({ description: 'Report every changed path (`-v`).' })),
  },
  { additionalProperties: false },
);

export interface ModeTarget {
  readonly directory: boolean;
  readonly target: ResolvedTarget;
}
type ModeChange = { readonly ctx: Ctx; readonly input: Ro<Input> }
  & { readonly referenceMode: number | undefined; readonly target: ResolvedTarget };
export const referenceModeFor = async (ctx: Ctx, input: Ro<Input>): Promise<number | undefined> => {
  if (typeof input.reference === 'undefined') {
    return NO_VALUE;
  }
  const reference: ResolvedTarget = await ctx.sandbox.resolveFollow(input.reference);
  await ctx.permission.assert([{ boundary: ctx.sandbox.boundaryFor(reference.full, 'file'), target: reference }]);
  return bitwiseAnd(num((await ctx.sandbox.lstat(reference.full, input.reference)).mode), OCTAL_7777);
};
const entryStats = async (change: Ro<ModeChange>): Promise<Stats | BigIntStats> => {
  const { ctx, ...remainder1 } = change;
  const { target, input } = remainder1;
  if (input.noDereference ?? false) {
    return await ctx.sandbox.lstat(target.full, target.requested);
  }
  return await ctx.sandbox.stat(target.full, target.requested);
};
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
const assertModeTarget = function assertModeTarget(change: Ro<ModeChange>, stats: Ro<Stats | BigIntStats>): void {
  if ((change.input.noDereference ?? false) && stats.isSymbolicLink()) {
    throw new FsError(
      `"${change.target.requested}" is a symlink; -h is not supported on this platform.`,
      'unsupported',
    );
  }
};
const nextModeFor = (change: Ro<ModeChange>, stats: Ro<Stats | BigIntStats>): number => {
  if (typeof change.referenceMode !== 'undefined') {
    return change.referenceMode;
  }
  return parseMode(
    String(change.input.mode),
    bitwiseAnd(num(stats.mode), OCTAL_7777),
    stats.isDirectory(),
  );
};
const modeUnchanged = (
  change: Ro<ModeChange>,
  stats: Ro<Stats | BigIntStats>,
  nextMode: number,
): boolean => (change.input.changes ?? false) && bitwiseAnd(num(stats.mode), OCTAL_7777) === nextMode;
export const applyMode = async (change: Ro<ModeChange>): Promise<boolean> => {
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
