import { BulkOwnershipApplier } from '@/tools/filesystem/modify/chown/bulk-ownership-applier.js';
import type { Entry as ChownEntry } from '@/tools/filesystem/modify/chown/entry.js';
import type { Input as ChownInput } from '@/tools/filesystem/modify/chown/input.js';
import type { Outcome as ChownOutcome } from '@/tools/filesystem/modify/chown/outcome.js';
import { ConcurrentTreeWalker } from '@/core/fs/traversal/concurrent-tree-walker.js';
import { EnvironmentConcurrencyResolver } from '@/core/runtime/concurrency/environment-concurrency-resolver.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { FileIdentityResolver } from '@/core/fs/ids/file-identity-resolver.js';
import { FileOwnerChanger } from '@/tools/filesystem/modify/chown/file-owner-changer.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { OwnedTarget } from '@/tools/filesystem/modify/chown/owned-target.js';
import type { Ownership } from '@/tools/filesystem/modify/chown/ownership.js';
import { PasswdGroupIdentityResolver } from '@/core/fs/ids/passwd-group-identity-resolver.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Stats } from 'node:fs';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';

/** Runtime-backed chown orchestration for targets, walk, and ownership. */
export class Applier {
  private readonly identity: Ro<FileIdentityResolver>;

  private readonly ownership: BulkOwnershipApplier;

  private readonly walker: Ro<ConcurrentTreeWalker>;

  public constructor(runtime: Ro<Runtime>) {
    const errors: ErrorNormalizer = new ErrnoErrorNormalizer();
    this.identity = new PasswdGroupIdentityResolver(runtime);
    this.walker = new ConcurrentTreeWalker(
      runtime,
      errors,
      new EnvironmentConcurrencyResolver(runtime),
    );
    this.ownership = new BulkOwnershipApplier(new FileOwnerChanger(runtime));
  }

  private static assertExclusive(
    named: string | undefined,
    numeric: number | undefined,
    namedLabel: string,
    numericLabel: string,
  ): void {
    if (typeof named !== 'undefined' && typeof numeric !== 'undefined') {
      throw new FsError(`${namedLabel} and ${numericLabel} are mutually exclusive.`, 'invalid');
    }
  }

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

  private static permissionEntries(ctx: Ro<RunContext>, entries: readonly ChownEntry[]): PermissionEntry[] {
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

  public async apply(ctx: Ro<RunContext>, input: Ro<ChownInput>): Promise<ChownOutcome> {
    const ownership: Ownership = await this.resolveOwnership(input);

    const targets: OwnedTarget[] = await Applier.ownedTargets(
      ctx,
      input.paths,
      input.noDereference ?? false,
    );

    const entries: ChownEntry[] = await this.collectEntries(
      ctx,
      targets,
      input,
    );
    await ctx.permission.assert(Applier.permissionEntries(ctx, entries));
    await this.ownership.apply({
      ctx,
      entries,
      noDereference: input.noDereference ?? false,
      ownership,
    });
    return {
      changed: entries.length,
      gid: ownership.gid ?? null,
      uid: ownership.uid ?? null,
    };
  }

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

  private async resolveOwnership(input: Ro<ChownInput>): Promise<Ownership> {
    Applier.assertExclusive(
      input.user,
      input.uid,
      'user',
      'uid',
    );
    Applier.assertExclusive(
      input.group,
      input.gid,
      'group',
      'gid',
    );
    const uid: number | undefined = typeof input.user === 'undefined'
      ? input.uid
      : await this.identity.resolveUid(input.user);

    const gid: number | undefined = typeof input.group === 'undefined'
      ? input.gid
      : await this.identity.resolveGid(input.group);

    const hasNoIds: boolean = typeof uid === 'undefined' && typeof gid === 'undefined';
    if (hasNoIds) {
      throw new FsError('at least one of user or group is required.', 'invalid');
    }
    return {
      gid,
      uid,
    };
  }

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
