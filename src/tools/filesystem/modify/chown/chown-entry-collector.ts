import type { Entry as ChownEntry } from '@/tools/filesystem/modify/chown/entry.js';
import type { Input as ChownInput } from '@/tools/filesystem/modify/chown/input.js';
import type { ConcurrentTreeWalker } from '@/core/fs/traversal/concurrent-tree-walker.js';
import type { OwnedTarget } from '@/tools/filesystem/modify/chown/owned-target.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Stats } from 'node:fs';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';

/**
 * Collects chown entries and permission descriptors for resolved targets.
 */
export class ChownEntryCollector {
  private readonly walker: Ro<ConcurrentTreeWalker>;

  /**
   * Creates an entry collector backed by a tree walker.
   *
   * @param walker The walker input.
   */
  public constructor(walker: Ro<ConcurrentTreeWalker>) {
    this.walker = walker;
  }

  /**
   * Builds permission entries for collected chown entries.
   *
   * @param ctx The ctx input.
   * @param entries The entries input.
   * @returns The resulting value.
   */
  public static permissionEntries(ctx: Ro<RunContext>, entries: readonly ChownEntry[]): PermissionEntry[] {
    return entries.map((entry: Ro<ChownEntry>): PermissionEntry => ({
      boundary: ctx.sandbox.boundaryFor(entry.full, entry.directory ? 'directory' : 'file'),
      target: {
        full: entry.full,
        outside: entry.outside,
        realAncestor: entry.full,
        requested: entry.requested,
      },
    }));
  }

  /**
   * Resolves requested paths into owned targets.
   *
   * @param ctx The ctx input.
   * @param paths The paths input.
   * @param noDereference The no dereference input.
   * @returns The resulting value.
   */
  private static async ownedTargets(
    ctx: Ro<RunContext>,
    paths: readonly string[],
    noDereference: boolean,
  ): Promise<OwnedTarget[]> {
    const targets: OwnedTarget[] = [];
    await ctx.tasks.eachSequential(paths, async (requested: string): Promise<void> => {
      const target = noDereference
        ? await ctx.sandbox.resolveForCreate(requested)
        : await ctx.sandbox.resolveFollow(requested);
      ctx.sandbox.assertSafeToDelete(target.full);
      targets.push({
        requested,
        target,
      });
    });
    return targets;
  }

  /**
   * Collects entries for every requested target.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async collect(ctx: Ro<RunContext>, input: Ro<ChownInput>): Promise<ChownEntry[]> {
    const targets: OwnedTarget[] = await ChownEntryCollector.ownedTargets(
      ctx,
      input.paths,
      input.noDereference ?? false,
    );
    return await this.collectEntries(
      ctx,
      targets,
      input,
    );
  }

  /**
   * Collects root entries and recursive descendants for owned targets.
   *
   * @param ctx The ctx input.
   * @param targets The targets input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private async collectEntries(
    ctx: Ro<RunContext>,
    targets: readonly OwnedTarget[],
    input: Ro<ChownInput>,
  ): Promise<ChownEntry[]> {
    const entries: ChownEntry[] = [];
    const noDereference: boolean = input.noDereference ?? false;
    await ctx.tasks.eachSequential(targets, async ({ requested, target }: Ro<OwnedTarget>): Promise<void> => {
      const stats: Stats = await ctx.sandbox.lstat(target.full, requested);
      entries.push({
        directory: stats.isDirectory(),
        full: target.full,
        outside: target.outside,
        requested,
      });
      if ((input.recursive ?? false) && stats.isDirectory()) {
        entries.push(...await this.walkChildren(
          ctx,
          target,
          noDereference,
        ));
      }
    });
    return entries;
  }

  /**
   * Walks descendant entries below one directory target.
   *
   * @param ctx The ctx input.
   * @param target The target input.
   * @param noDereference The no dereference input.
   * @returns The resulting value.
   */
  private async walkChildren(
    ctx: Ro<RunContext>,
    target: Ro<ResolvedTarget>,
    noDereference: boolean,
  ): Promise<ChownEntry[]> {
    const walked: readonly WalkEntry[] = await this.walker.walkAll(target.full, {
      concurrency: ctx.concurrency,
      includeHidden: true,
      recursive: true,
      signal: ctx.signal,
    });
    return walked
      .filter((entry: Ro<WalkEntry>): boolean => noDereference || !entry.stats.isSymbolicLink())
      .map((entry: Ro<WalkEntry>): ChownEntry => ({
        directory: entry.stats.isDirectory(),
        full: entry.path,
        outside: target.outside,
        requested: entry.path,
      }));
  }
}
