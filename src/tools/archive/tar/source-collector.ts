import * as path from 'node:path';
import type { WalkOptions as ArchiveWalkOptions } from '@/core/archive/members/walk-options.js';
import { ConcurrentArchiveMemberWalker } from '@/core/archive/members/concurrent-archive-member-walker.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import { RelativeArchiveSourceNamer } from '@/core/archive/members/relative-archive-source-namer.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SourceMember } from '@/core/archive/members/source-member.js';
import type { Stats } from 'node:fs';
import { ExcludeFilter as TarExcludeFilter } from '@/tools/archive/tar/exclude-filter.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';

interface CollectionRequest {
  readonly include: (entry: Ro<WalkEntry>, member: string) => boolean;
  readonly requested: string;
  readonly walker: ConcurrentArchiveMemberWalker;
}

/**
 * Collects requested sources with exclude globs and excluded-directory pruning.
 */
export class SourceCollector {
  private readonly abort: FsAbortSignalChecker = new FsAbortSignalChecker();

  private readonly namer: RelativeArchiveSourceNamer = new RelativeArchiveSourceNamer();

  private readonly nodePath: typeof path = path;

  /**
   * Collects the configured value.
   *
   * @param ctx The ctx input.
   * @param requestedPaths The requested paths input.
   * @param createBase The create base input.
   * @param excludes The excludes input.
   * @returns The resulting value.
   */
  public readonly collect: (
    ctx: Ro<RunContext>,
    requestedPaths: Ro<readonly string[]>,
    createBase: string,
    excludes: ((input: string) => boolean) | undefined,
  ) => Promise<SourceMember[]> = async (
    ctx,
    requestedPaths,
    createBase,
    excludes,
  ): Promise<SourceMember[]> => {
    const collected: SourceMember[] = [];
    const filter: TarExcludeFilter = new TarExcludeFilter(excludes);

    /**
     * Handles the include operation.
     *
     * @param entry The entry input.
     * @param member The member input.
     * @returns The resulting value.
     */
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
  };

  /**
   * Collects the request.
   *
   * @param ctx The ctx input.
   * @param createBase The create base input.
   * @param request The request input.
   * @returns The resulting value.
   */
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

  /**
   * Handles the own member operation.
   *
   * @param ctx The ctx input.
   * @param createBase The create base input.
   * @param request The request input.
   * @returns The resulting value.
   */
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
