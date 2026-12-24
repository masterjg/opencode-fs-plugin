import * as path from 'node:path';
import {
  type ArchiveEntryKind,
  assertArchivePlan,
  assertArchiveSymlinkPlan,
  assertSafeLinkTarget,
  chmodDirectoryNoFollow,
  finalDirectoryPlans,
  resolveArchiveTarget,
  safeDirectoryMode,
  throwIfAborted,
} from './safe-output.js';
import type { Ctx } from './types.js';
import { mapLimit } from './parallel.js';
import { ONE } from './numbers.js';
import type { ResolvedTarget } from './sandbox.js';
import type { Ro } from './readonly.js';
export const planArchiveTarget = async (
  ctx: Ctx,
  root: Exclude<Extract<Exclude<Extract<string, unknown>, never>, unknown>, never>,
  name: string,
  kind: ArchiveEntryKind,
  linkname?: string,
): Promise<ResolvedTarget> => {
  throwIfAborted(ctx.signal);
  if (kind === 'symlink' && typeof linkname !== 'undefined') {
    assertSafeLinkTarget(linkname);
  }
  return await resolveArchiveTarget(
    ctx.sandbox,
    root,
    path.join(root, name),
    kind,
  );
};
const assertExtractionPlan = async function assertExtractionPlan(
  ctx: Exclude<Extract<Ctx, unknown>, never>,
  plans: Ro<readonly { readonly kind: ArchiveEntryKind; readonly target: ResolvedTarget }[]>,
  root: Ro<ResolvedTarget>,
): Promise<void> {
  throwIfAborted(ctx.signal);
  assertArchiveSymlinkPlan(plans);
  await assertArchivePlan(
    ctx.permission,
    plans,
    { boundary: root.full, target: root },
  );
};
export interface ExtractionRun<
  TSource,
  TPlan extends { readonly kind: ArchiveEntryKind; readonly target: ResolvedTarget },
> {
  readonly modeOf?: ((item: TPlan) => number) | undefined;
  readonly nameOf: (item: TPlan) => string;
  readonly plan: (source: Ro<TSource>) => Promise<TPlan>;
  readonly prepare?: (() => Promise<void>) | undefined;
  readonly root: ResolvedTarget;
  readonly sources: readonly TSource[];
  readonly write: (item: TPlan) => Promise<void>;
}
const writePlannedEntries = async function writePlannedEntries<
  TSource,
  TPlan extends { readonly kind: ArchiveEntryKind; readonly target: ResolvedTarget },
>(
  ctx: Ctx,
  run: Ro<ExtractionRun<TSource, TPlan>>,
  planned: readonly TPlan[],
): Promise<string[]> {
  const names: string[] = [];
  await mapLimit(planned, ONE, async (item): Promise<void> => {
    throwIfAborted(ctx.signal);
    await run.write(item);
    names.push(run.nameOf(item));
  });
  return names;
};
const applyDirectoryModes = async function applyDirectoryModes<
  T extends { readonly kind: ArchiveEntryKind; readonly target: ResolvedTarget },
>(ctx: Ctx, plans: readonly T[], modeOf: (plan: T) => number): Promise<void> {
  await mapLimit(finalDirectoryPlans(plans), ONE, async (plan): Promise<void> => {
    throwIfAborted(ctx.signal);
    await chmodDirectoryNoFollow(plan.target.full, safeDirectoryMode(modeOf(plan)));
  });
};
export const runArchiveExtraction = async function runArchiveExtraction<
  TSource,
  TPlan extends Exclude<Extract<{ readonly kind: ArchiveEntryKind; readonly target: ResolvedTarget }, unknown>, never>,
>(ctx: Ctx, run: Ro<ExtractionRun<TSource, TPlan>>): Promise<string[]> {
  const planned: TPlan[] = await mapLimit(
    run.sources,
    ctx.concurrency,
    run.plan,
    ctx.signal,
  );
  await assertExtractionPlan(
    ctx,
    planned,
    run.root,
  );
  await run.prepare?.();
  const names: string[] = await writePlannedEntries(
    ctx,
    run,
    planned,
  );
  if (typeof run.modeOf !== 'undefined') {
    await applyDirectoryModes(
      ctx,
      planned,
      run.modeOf,
    );
  }
  return names;
};
