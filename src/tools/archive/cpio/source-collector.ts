import * as path from 'node:path';
import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import type { Request as ArchiveRequest } from '@/core/archive/shared/request.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ConcurrentArchiveMemberWalker } from '@/core/archive/members/concurrent-archive-member-walker.js';
import type { Input as CpioInput } from '@/tools/archive/cpio/input.js';
import { Factory as CpioMemberFactory } from '@/tools/archive/cpio/member/factory.js';
import type { SourceEntry as CpioSourceEntry } from '@/tools/archive/cpio/source-entry.js';
import type { IO } from '@/core/contracts/io.js';
import { RelativeArchiveSourceNamer } from '@/core/archive/members/relative-archive-source-namer.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SandboxArchiveRequestResolver } from '@/core/archive/extraction/sandbox-archive-request-resolver.js';
import type { SourceMember } from '@/core/archive/members/source-member.js';
import type { Stats } from 'node:fs';

/**
 * Collects cpio members from stdin or requested filesystem paths.
 */
export class SourceCollector {
  private readonly members: CpioMemberFactory = new CpioMemberFactory();

  private readonly requests: SandboxArchiveRequestResolver = new SandboxArchiveRequestResolver();

  private readonly sourceNames: RelativeArchiveSourceNamer = new RelativeArchiveSourceNamer();

  /**
   * Asserts the permission.
   *
   * @param ctx The ctx input.
   * @param request The request input.
   */
  private static async assertPermission(
    ctx: Ro<RunContext>,
    request: Ro<ArchiveRequest>,
  ): Promise<void> {
    const stats: Stats = request.stats;
    await ctx.permission.assert([{
      boundary: ctx.sandbox.boundaryFor(
        request.target.full,
        stats.isDirectory() ? 'directory' : 'file',
      ),
      target: request.target,
    }]);
  }

  /**
   * Handles the source base operation.
   *
   * @param ctx The ctx input.
   * @param directory The directory input.
   * @returns The resulting value.
   */
  private static async sourceBase(ctx: Ro<RunContext>, directory?: string): Promise<string> {
    if (typeof directory === 'undefined') {
      return ctx.sandbox.root;
    }
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(directory, { allowRoot: true });
    return target.full;
  }

  /**
   * Collects the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
  public async collect(
    ctx: Ro<RunContext>,
    input: Ro<CpioInput>,
    io: Ro<IO>,
  ): Promise<ArchiveMember[]> {
    const paths: readonly string[] | undefined = input.paths;
    if (typeof paths === 'undefined' || paths.length === CollectionSizes.empty) {
      return [await this.members.buildStdin(
        ctx,
        input,
        io,
      )];
    }
    const base: string = await SourceCollector.sourceBase(ctx, input.directory);
    const entries: ArchiveMember[] = [];
    await ctx.tasks.eachSequential(paths, async (requested: string): Promise<void> => {
      entries.push(...await this.collectPath(
        ctx,
        base,
        requested,
      ));
    });
    return entries;
  }

  /**
   * Collects the entry.
   *
   * @param ctx The ctx input.
   * @param base The base input.
   * @param requested The requested input.
   * @returns The resulting value.
   */
  private async collectEntry(
    ctx: Ro<RunContext>,
    base: string,
    requested: string,
  ): Promise<CpioSourceEntry> {
    const source: string = path.resolve(base, requested);
    const request: ArchiveRequest = await this.requests.resolve(ctx, source);
    const stats: Stats = request.stats;
    await SourceCollector.assertPermission(ctx, request);
    const name: string = this.sourceNames.name(
      requested,
      request.target.full,
      base,
      ctx.sandbox.root,
    );
    const entry: ArchiveMember = await this.members.buildPath(
      ctx,
      request.target.full,
      name,
      stats,
    );
    return {
      directory: stats.isDirectory(),
      entry,
      target: request.target,
    };
  }

  /**
   * Collects the path.
   *
   * @param ctx The ctx input.
   * @param base The base input.
   * @param requested The requested input.
   * @returns The resulting value.
   */
  private async collectPath(
    ctx: Ro<RunContext>,
    base: string,
    requested: string,
  ): Promise<ArchiveMember[]> {
    const source: CpioSourceEntry = await this.collectEntry(
      ctx,
      base,
      requested,
    );
    if (!source.directory) {
      return [source.entry];
    }
    return [
      source.entry,
      ...await this.directoryChildren(
        ctx,
        source.target,
        source.entry.name,
      ),
    ];
  }

  /**
   * Handles the directory children operation.
   *
   * @param ctx The ctx input.
   * @param target The target input.
   * @param name The name input.
   * @returns The resulting value.
   */
  private async directoryChildren(
    ctx: Ro<RunContext>,
    target: Ro<ResolvedTarget>,
    name: string,
  ): Promise<ArchiveMember[]> {
    const walker: ConcurrentArchiveMemberWalker = new ConcurrentArchiveMemberWalker(ctx.runtime);
    const children: SourceMember[] = await walker.walk(target.full, name, {
      concurrency: ctx.concurrency,
      signal: ctx.signal,
    });
    return await ctx.tasks.map({
      items: children,

      /**
       * Handles the mapper operation.
       *
       * @param child The child input.
       * @returns The resulting value.
       */
      mapper: async (child: Ro<SourceMember>): Promise<ArchiveMember> => await this.members.buildPath(
        ctx,
        child.full,
        child.name,
        child.stats,
      ),
      signal: ctx.signal,
    });
  }
}
