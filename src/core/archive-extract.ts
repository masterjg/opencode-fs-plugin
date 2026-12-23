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
import type { DeepReadonly } from './readonly.js';
import { mapLimit } from './parallel.js';
import { ONE } from './numbers.js';
import type { ResolvedTarget } from './sandbox.js';
import type { RunContext } from './types.js';

/**
 * Resolves one archive member destination and validates a link target.
 *
 * @param ctx - Run context.
 * @param root - Extraction root path.
 * @param name - Safe relative member name.
 * @param kind - Member kind.
 * @param linkname - Symlink target when the member is a link.
 * @returns The resolved destination.
 */
export const planArchiveTarget = async (
  ctx: DeepReadonly<RunContext>,
  root: string,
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

/**
 * Validates a planned extraction and asserts one bulk permission request.
 *
 * @param ctx - Run context.
 * @param plans - Planned extraction entries.
 * @param root - Extraction root target.
 * @returns Nothing.
 */
const assertExtractionPlan = async function assertExtractionPlan(
  ctx: DeepReadonly<RunContext>,
  plans: DeepReadonly<readonly { readonly kind: ArchiveEntryKind; readonly target: ResolvedTarget }[]>,
  root: DeepReadonly<ResolvedTarget>,
): Promise<void> {
  throwIfAborted(ctx.signal);
  assertArchiveSymlinkPlan(plans);
  await assertArchivePlan(
    ctx.permission,
    plans,
    { boundary: root.full, target: root },
  );
};

/** One planned extraction run. */
export interface ExtractionRun<
  TSource,
  TPlan extends { readonly kind: ArchiveEntryKind; readonly target: ResolvedTarget },
> {
  readonly modeOf?: ((item: TPlan) => number) | undefined;
  readonly nameOf: (item: TPlan) => string;
  readonly plan: (source: DeepReadonly<TSource>) => Promise<TPlan>;
  readonly prepare?: (() => Promise<void>) | undefined;
  readonly root: ResolvedTarget;
  readonly sources: readonly TSource[];
  readonly write: (item: TPlan) => Promise<void>;
}

/**
 * Plans and writes the members of one archive extraction run.
 *
 * @param ctx - Run context.
 * @param run - Sources, root, and per-item callbacks.
 * @param planned - Validated member plans.
 * @returns Written member names.
 */
const writePlannedEntries = async function writePlannedEntries<
  TSource,
  TPlan extends { readonly kind: ArchiveEntryKind; readonly target: ResolvedTarget },
>(
  ctx: DeepReadonly<RunContext>,
  run: DeepReadonly<ExtractionRun<TSource, TPlan>>,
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

/**
 * Applies directory modes deepest-first after extraction.
 *
 * @param ctx - Run context.
 * @param plans - Planned extraction entries.
 * @param modeOf - Reads the entry mode.
 * @returns Nothing.
 */
const applyDirectoryModes = async function applyDirectoryModes<
  T extends { readonly kind: ArchiveEntryKind; readonly target: ResolvedTarget },
>(ctx: DeepReadonly<RunContext>, plans: readonly T[], modeOf: (plan: T) => number): Promise<void> {
  await mapLimit(finalDirectoryPlans(plans), ONE, async (plan): Promise<void> => {
    throwIfAborted(ctx.signal);
    await chmodDirectoryNoFollow(plan.target.full, safeDirectoryMode(modeOf(plan)));
  });
};

/**
 * Plans, validates, writes, and applies modes for one extraction run.
 *
 * @param ctx - Run context.
 * @param run - Sources, root, and per-item callbacks.
 * @returns Written member names.
 */
export const runArchiveExtraction = async function runArchiveExtraction<
  TSource,
  TPlan extends { readonly kind: ArchiveEntryKind; readonly target: ResolvedTarget },
>(ctx: DeepReadonly<RunContext>, run: DeepReadonly<ExtractionRun<TSource, TPlan>>): Promise<string[]> {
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
