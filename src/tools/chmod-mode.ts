import type { BigIntStats, Stats } from 'node:fs';
import { fromErrno, FsError } from '../core/errors.js';
import { bitwiseAnd } from '../core/bitwise.js';
import type { Ctx } from '../core/types.js';
import { decodeSchema } from '../core/json-schema.js';
import { fs } from '../core/runtime.js';
import { NO_VALUE } from '../core/absent.js';
import { num } from '../core/fsutil.js';
import { OCTAL_7777 } from '../core/numbers-base.js';
import { parseMode } from '../core/mode.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import type { TSchema } from '@sinclair/typebox';
type InputSchemaSpec = `
changes:b?
mode:s?
noDereference:b?
paths:s[]
recursive:b?
reference:s?
silent:b?
verbose:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
export const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJyZXF1aXJlZCI6WyJwYXRocyJdLCJwcm9wZXJ0
  aWVzIjp7ImNoYW5nZXMiOnsiZGVzY3JpcHRpb24iOiJSZXBvcnQgb25seSBhY3R1YWwgY2hhbmdlcyAoYC1jYCkuIiwidHlwZSI6
  ImJvb2xlYW4ifSwibW9kZSI6eyJkZXNjcmlwdGlvbiI6Ik9jdGFsIG9yIHN5bWJvbGljIG1vZGUsIGUuZy4gNzU1IG9yIHU9cnd4
  LGdvPXJ4LiIsInR5cGUiOiJzdHJpbmcifSwibm9EZXJlZmVyZW5jZSI6eyJkZXNjcmlwdGlvbiI6IlJlZnVzZSB0byBmb2xsb3cg
  c3ltbGlua3MgKGAtaGApLiIsInR5cGUiOiJib29sZWFuIn0sInBhdGhzIjp7Im1pbkl0ZW1zIjoxLCJ0eXBlIjoiYXJyYXkiLCJp
  dGVtcyI6eyJtaW5MZW5ndGgiOjEsInR5cGUiOiJzdHJpbmcifX0sInJlY3Vyc2l2ZSI6eyJkZXNjcmlwdGlvbiI6IkNoYW5nZSBt
  b2RlcyByZWN1cnNpdmVseSAoYC1SYCkuIiwidHlwZSI6ImJvb2xlYW4ifSwicmVmZXJlbmNlIjp7ImRlc2NyaXB0aW9uIjoiVXNl
  IGFub3RoZXIgZmlsZSdzIG1vZGUgKGAtLXJlZmVyZW5jZWApLiIsInR5cGUiOiJzdHJpbmcifSwic2lsZW50Ijp7ImRlc2NyaXB0
  aW9uIjoiU3VwcHJlc3MgbW9zdCBlcnJvcnMgKGAtZmApLiIsInR5cGUiOiJib29sZWFuIn0sInZlcmJvc2UiOnsiZGVzY3JpcHRp
  b24iOiJSZXBvcnQgZXZlcnkgY2hhbmdlZCBwYXRoIChgLXZgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9fX0=
`);
export type Input = InputSchemaInput;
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
