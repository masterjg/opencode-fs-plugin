import * as path from 'node:path';
import type { ArchiveSourceNaming } from '@/tools/shared/archive/archive-source-naming.js';
import type { ArchiveWalkOptions } from '@/tools/shared/archive/archive-walk-options.js';
import { ConcurrentArchiveMemberWalker } from '@/tools/shared/archive/walk-archive-members.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import { RelativeArchiveSourceNamer } from '@/tools/shared/archive/archive-source-name.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SourceMember } from '@/tools/shared/archive/source-member.js';
import type { Stats } from 'node:fs';
import { TarExcludeFilter } from './tar-exclude-filter.js';
import type { TarSourceCollecting } from './tar-source-collecting.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';

interface CollectionRequest {
  readonly include: (entry: Ro<WalkEntry>, member: string) => boolean;
  readonly requested: string;
  readonly walker: ConcurrentArchiveMemberWalker;
}

/** Collects requested sources with exclude globs and excluded-directory pruning. */
export class TarSourceCollector implements TarSourceCollecting {
  private readonly abort: FsAbortSignalChecker = new FsAbortSignalChecker();

  private readonly namer: Ro<ArchiveSourceNaming> = new RelativeArchiveSourceNamer();

  private readonly nodePath: typeof path = path;

  public async collect(
    ctx: Ro<RunContext>,
    requestedPaths: Ro<readonly string[]>,
    createBase: string,
    excludes: ((input: string) => boolean) | undefined,
  ): Promise<SourceMember[]> {
    const collected: SourceMember[] = [];
    const filter: TarExcludeFilter = new TarExcludeFilter(excludes);
    const include = (entry: Ro<WalkEntry>, member: string): boolean => filter.include(
      entry,
      member,
    );
    const walker: ConcurrentArchiveMemberWalker = new ConcurrentArchiveMemberWalker(ctx.runtime);
    await ctx.tasks.eachSequential(requestedPaths, async (requested: string): Promise<void> => {
      this.abort.check(ctx.signal);
      collected.push(...await this.collectRequest(ctx, createBase, {
        include,
        requested,
        walker,
      }));
    });
    return collected;
  }

  private async collectRequest(
    ctx: Ro<RunContext>,
    createBase: string,
    request: Ro<CollectionRequest>,
  ): Promise<SourceMember[]> {
    const own: SourceMember = await this.ownMember(
      ctx,
      createBase,
      request,
    );
    if (!own.stats.isDirectory()) {
      return [own];
    }
    const options: Ro<ArchiveWalkOptions> = {
      concurrency: ctx.concurrency,
      include: request.include,
      signal: ctx.signal,
    };
    const children: SourceMember[] = await request.walker.walk(
      own.full,
      own.name,
      options,
    );
    return [own, ...children];
  }

  private async ownMember(
    ctx: Ro<RunContext>,
    createBase: string,
    request: Ro<CollectionRequest>,
  ): Promise<SourceMember> {
    const source: string = this.nodePath.isAbsolute(request.requested)
      ? request.requested
      : this.nodePath.join(createBase, request.requested);
    const resolved = await ctx.sandbox.resolveExisting(source, { allowRoot: true });
    const stats: Stats = await ctx.sandbox.lstat(resolved.full, request.requested);
    return {
      full: resolved.full,
      name: this.namer.name(
        request.requested,
        resolved.full,
        createBase,
        ctx.sandbox.root,
      ),
      stats,
    };
  }
}
