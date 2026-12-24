import {
  applyMode,
  type Input,
  inputSchema,
  type ModeTarget,
  referenceModeFor,
} from './chmod-mode.js';
import type { BigIntStats, Stats } from 'node:fs';
import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { walkAll, type WalkEntry } from '../core/fsutil.js';
import { eachSequential } from '../core/sequential.js';
import { FsError } from '../core/errors.js';
import { mk } from '../core/marker.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import { toolSpec } from '../core/tool-spec.js';
const recurseTargets = async (ctx: Ctx, root: Ro<ResolvedTarget>, input: Ro<Input>): Promise<ModeTarget[]> => {
  const walkEntries: WalkEntry[] = await walkAll(root.full, {
    ...{ concurrency: ctx.concurrency, recursive: true },
    ...{ signal: ctx.signal },
  });
  return walkEntries
    .filter(
      (entry: Ro<WalkEntry>): boolean => (input.noDereference ?? false) || !entry.stats.isSymbolicLink(),
    )
    .map((entry: Ro<WalkEntry>): ModeTarget => ({
      directory: entry.stats.isDirectory(),
      target: {
        ...{ full: entry.path, outside: root.outside },
        ...{ realAncestor: root.realAncestor, requested: entry.path },
      },
    }));
};
const modeTargets = async (ctx: Ctx, requested: string, input: Ro<Input>): Promise<ModeTarget[]> => {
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
const reportChanged = (changed: readonly string[], input: Ro<Input>): string => {
  if (!(input.verbose ?? false) && !(input.changes ?? false)) {
    return '';
  }
  return changed.map((item: string): string => `mode of '${item}' changed`).join('\n');
};
const permissionEntries = (
  ctx: Ctx,
  targets: Ro<readonly ModeTarget[]>,
): { boundary: string; target: ResolvedTarget }[] => targets.map(
  (entry: Ro<ModeTarget>): { boundary: string; target: ResolvedTarget } => ({
    boundary: ctx.sandbox.boundaryFor(entry.target.full, entry.directory ? 'directory' : 'file'),
    target: entry.target,
  }),
);
const processPath = async (
  ctx: Extract<Ctx, object>,
  input: Ro<Input>,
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
    const applied: boolean = await applyMode({ ...{ ctx, input }, ...{ referenceMode, target: entry.target } });
    if (applied) {
      changed.push(entry.target.requested);
    }
  });
  return changed;
};
const runChmod: ToolSpec<Input>['run'] = async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
  if (typeof input.mode === 'undefined' && typeof input.reference === 'undefined') {
    throw new FsError('mode or reference is required.', 'invalid');
  }
  const referenceMode: number | undefined = await referenceModeFor(ctx, input);
  const changed: string[] = [];
  await eachSequential(input.paths, async (requested): Extract<Promise<void>, unknown> => {
    changed.push(...await processPath(
      ctx,
      input,
      requested,
      referenceMode,
    ));
  });
  return mk(textResult(reportChanged(changed, input), { changed }), /m1ln/u);
};
const CHMOD_META: string = `
  eyJkZXNjcmlwdGlvbiI6IkNoYW5nZSBmaWxlIG1vZGVzIHdpdGggTGludXggYGNobW9kYCBzZW1hbnRpY3MgKGAtUmAsIGAtLXJl
  ZmVyZW5jZWAsIGAtdmAsIGAtY2AsIGAtZmApLiBTdXBwb3J0cyBvY3RhbCBhbmQgc3ltYm9saWMgbW9kZXMuIiwibXV0YXRlcyI6
  dHJ1ZSwibmFtZSI6ImNobW9kIiwicGlwZWFibGUiOmZhbHNlfQ==
`;
export const chmodTool: ToolSpec<Input> = toolSpec<Input>(CHMOD_META, [inputSchema, runChmod]);
