import type { BigIntStats, Stats } from 'node:fs';
import { boolField, textField } from '../core/text-tool.js';
import { fromErrno, FsError } from '../core/errors.js';
import {
  num,
  walkAll,
  type WalkEntry,
} from '../core/fsutil.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import { bitwiseAnd } from '../core/bitwise.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { fs } from '../core/runtime.js';
import { NO_VALUE } from '../core/absent.js';
import { OCTAL_7777 } from '../core/numbers-base.js';
import { ONE } from '../core/numbers.js';
import { parseMode } from '../core/mode.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Static } from '@sinclair/typebox';
import { typebox } from '../core/typebox.js';
const inputSchema = typebox.object(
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
type Input = Static<typeof inputSchema>;
interface ModeTarget {
  readonly directory: boolean;
  readonly target: ResolvedTarget;
}
interface ModeChange {
  readonly ctx: RunContext;
  readonly input: Input;
  readonly referenceMode: number | undefined;
  readonly target: ResolvedTarget;
}

/** Reads the mode bits of the `--reference` file, if one was requested. @param ctx - Run context. @param input - Parsed chmod input. @returns The reference mode, or undefined. */
const referenceModeFor = async (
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

/** Resolves one requested path plus its recursive children into mode targets. @param ctx - Run context. @param requested - Requested path. @param input - Parsed chmod input. @returns The target list, root first. */
const modeTargets = async (
  ctx: DeepReadonly<RunContext>,
  requested: string,
  input: DeepReadonly<Input>,
): Promise<ModeTarget[]> => {
  const root: ResolvedTarget
    = input.noDereference ?? false
      ? await ctx.sandbox.resolveForCreate(requested)
      : await ctx.sandbox.resolveFollow(requested);
  ctx.sandbox.assertSafeToDelete(root.full);
  const rootStats: Stats | BigIntStats = await ctx.sandbox.lstat(root.full, requested);
  const targets: ModeTarget[] = [{ directory: rootStats.isDirectory(), target: root }];
  if (!(input.recursive ?? false) || !rootStats.isDirectory()) {
    return targets;
  }
  const walkEntries: WalkEntry[] = await walkAll(root.full, {
    concurrency: ctx.concurrency,
    recursive: true,
    signal: ctx.signal,
  });

  // Traversal symlinks are skipped: their targets were never resolved or gated.
  targets.push(
    ...walkEntries
      .filter(
        (entry: DeepReadonly<WalkEntry>): boolean => (input.noDereference ?? false) || !entry.stats.isSymbolicLink(),
      )
      .map((entry: DeepReadonly<WalkEntry>): ModeTarget => ({
        directory: entry.stats.isDirectory(),
        target: {
          full: entry.path,
          outside: root.outside,
          realAncestor: root.realAncestor,
          requested: entry.path,
        },
      })),
  );
  return targets;
};

/** Stats a target, following symlinks unless `-h` was requested. @param change - Mode change fields. @returns The entry stats. */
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

/** Applies the mode, swallowing the error when `-f` was requested. @param full - Resolved target path. @param mode - Mode bits to apply. @param silent - Whether errors are suppressed. @returns Resolves once the call settles. */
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

/** Applies one mode change to a resolved target. @param change - Mode change fields. @returns True when the mode was changed. */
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

const modeUnchanged = (
  change: DeepReadonly<ModeChange>,
  stats: DeepReadonly<Stats | BigIntStats>,
  nextMode: number,
): boolean => (change.input.changes ?? false) && bitwiseAnd(num(stats.mode), OCTAL_7777) === nextMode;

const applyMode = async (change: DeepReadonly<ModeChange>): Promise<boolean> => {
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

/** Renders the per-path change report. @param changed - Changed paths. @param input - Parsed chmod input. @returns The report text, or an empty string. */
const reportChanged = (changed: readonly string[], input: DeepReadonly<Input>): string => {
  if (!(input.verbose ?? false) && !(input.changes ?? false)) {
    return '';
  }
  return changed.map((item: string): string => `mode of '${item}' changed`).join('\n');
};

/** Applies the requested mode to every path, resolving a reference file once. @param ctx - Run context. @param input - Parsed chmod input. @returns The list of changed paths. */
const runChmod: ToolSpec<Input>['run'] = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
): Promise<ToolResult> => {
  if (typeof input.mode === 'undefined' && typeof input.reference === 'undefined') {
    throw new FsError('mode or reference is required.', 'invalid');
  }
  const referenceMode: number | undefined = await referenceModeFor(ctx, input);
  const changed: string[] = [];
  await eachSequential(input.paths, async (requested): Promise<void> => {
    const targets: ModeTarget[] = await modeTargets(
      ctx,
      requested,
      input,
    );
    await ctx.permission.assert(
      targets.map((entry: DeepReadonly<ModeTarget>): { boundary: string; target: ResolvedTarget } => ({
        boundary: ctx.sandbox.boundaryFor(entry.target.full, entry.directory ? 'directory' : 'file'),
        target: entry.target,
      })),
    );
    await eachSequential(targets, async (entry): Promise<void> => {
      if (
        await applyMode({
          ctx,
          input,
          referenceMode,
          target: entry.target,
        })
      ) {
        changed.push(entry.target.requested);
      }
    });
  });
  return textResult(reportChanged(changed, input), { changed });
};
export const chmodTool = {
  description:
    'Change file modes with Linux `chmod` semantics (`-R`, `--reference`, `-v`, `-c`, `-f`). Supports octal and symbolic modes.',
  mutates: true,
  name: 'chmod',
  pipeable: false,
  run: runChmod,
  schema: inputSchema,
} satisfies ToolSpec<Input>;
