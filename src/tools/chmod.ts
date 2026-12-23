import {
  applyMode,
  type Input,
  inputSchema,
  type ModeTarget,
  referenceModeFor,
} from './chmod-mode.js';
import type { BigIntStats, Stats } from 'node:fs';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import { walkAll, type WalkEntry } from '../core/fsutil.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { FsError } from '../core/errors.js';
import type { ResolvedTarget } from '../core/sandbox.js';

/**
 * Resolves recursive child targets for a directory root.
 *
 * @param ctx - Run context.
 * @param root - Resolved root target.
 * @param input - Parsed chmod input.
 * @returns Child mode targets.
 */
const recurseTargets = async (
  ctx: DeepReadonly<RunContext>,
  root: DeepReadonly<ResolvedTarget>,
  input: DeepReadonly<Input>,
): Promise<ModeTarget[]> => {
  const walkEntries: WalkEntry[] = await walkAll(root.full, {
    concurrency: ctx.concurrency,
    recursive: true,
    signal: ctx.signal,
  });

  // Traversal symlinks are skipped: their targets were never resolved or gated.
  return walkEntries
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
    }));
};

/**
 * Resolves one requested path plus its recursive children into mode targets.
 *
 * @param ctx - Run context.
 * @param requested - Requested path.
 * @param input - Parsed chmod input.
 * @returns The target list, root first.
 */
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
  targets.push(...await recurseTargets(
    ctx,
    root,
    input,
  ));
  return targets;
};

/**
 * Renders the per-path change report.
 *
 * @param changed - Changed paths.
 * @param input - Parsed chmod input.
 * @returns The report text, or an empty string.
 */
const reportChanged = (changed: readonly string[], input: DeepReadonly<Input>): string => {
  if (!(input.verbose ?? false) && !(input.changes ?? false)) {
    return '';
  }
  return changed.map((item: string): string => `mode of '${item}' changed`).join('\n');
};

/**
 * Builds permission entries for mode targets.
 *
 * @param ctx - Run context.
 * @param targets - Resolved mode targets.
 * @returns Permission entries.
 */
const permissionEntries = (
  ctx: DeepReadonly<RunContext>,
  targets: DeepReadonly<readonly ModeTarget[]>,
): { boundary: string; target: ResolvedTarget }[] => targets.map(
  (entry: DeepReadonly<ModeTarget>): { boundary: string; target: ResolvedTarget } => ({
    boundary: ctx.sandbox.boundaryFor(entry.target.full, entry.directory ? 'directory' : 'file'),
    target: entry.target,
  }),
);

/**
 * Applies mode changes to one requested path and returns changed targets.
 *
 * @param ctx - Run context.
 * @param input - Parsed chmod input.
 * @param requested - Requested path.
 * @param referenceMode - Resolved reference mode, if any.
 * @returns Changed target paths.
 */
const processPath = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  requested: string,
  referenceMode: number | undefined,
): Promise<string[]> => {
  const targets: ModeTarget[] = await modeTargets(
    ctx,
    requested,
    input,
  );
  await ctx.permission.assert(permissionEntries(ctx, targets));
  const changed: string[] = [];
  await eachSequential(targets, async (entry): Promise<void> => {
    const applied: boolean = await applyMode({
      ctx,
      input,
      referenceMode,
      target: entry.target,
    });
    if (applied) {
      changed.push(entry.target.requested);
    }
  });
  return changed;
};

/**
 * Applies the requested mode to every path, resolving a reference file once.
 *
 * @param ctx - Run context.
 * @param input - Parsed chmod input.
 * @returns The list of changed paths.
 */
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
    changed.push(...await processPath(
      ctx,
      input,
      requested,
      referenceMode,
    ));
  });
  return textResult(reportChanged(changed, input), { changed });
};
export const chmodTool = {
  description: [
    'Change file modes with Linux `chmod` semantics (`-R`, `--reference`, `-v`, `-c`, `-f`).',
    'Supports octal and symbolic modes.',
  ].join(' '),
  mutates: true,
  name: 'chmod',
  pipeable: false,
  run: runChmod,
  schema: inputSchema,
} satisfies ToolSpec<Input>;
