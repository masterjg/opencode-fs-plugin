import type { ArchiveRequest } from '@/tools/shared/archive/archive-request.js';
import type { ArchiveRequestResolving } from '@/tools/shared/archive/archive-request-resolving.js';
import type { ArchiveSourceNaming } from '@/tools/shared/archive/archive-source-naming.js';
import { ConcurrentArchiveMemberWalker } from '@/tools/shared/archive/concurrent-archive-member-walker.js';
import type { CpioInput } from './cpio-input.js';
import type { CpioMember } from './cpio-member.js';
import type { CpioMemberBuilding } from './cpio-member-building.js';
import { CpioMemberFactory } from './cpio-member-factory.js';
import type { CpioSourceCollecting } from './cpio-source-collecting.js';
import type { CpioSourceEntry } from './cpio-source-entry.js';
import type { IO } from '@/core/contracts/io.js';
import { RelativeArchiveSourceNamer } from '@/tools/shared/archive/relative-archive-source-namer.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SandboxArchiveRequestResolver } from '@/tools/shared/archive/sandbox-archive-request-resolver.js';
import type { SourceMember } from '@/tools/shared/archive/source-member.js';
import type { Stats } from 'node:fs';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Collects cpio members from stdin or requested filesystem paths. */
export class CpioSourceCollector implements CpioSourceCollecting {
  private readonly members: Ro<CpioMemberBuilding> = new CpioMemberFactory();

  private readonly requests: Ro<ArchiveRequestResolving> = new SandboxArchiveRequestResolver();

  private readonly sourceNames: Ro<ArchiveSourceNaming> = new RelativeArchiveSourceNamer();

  private readonly zero: number = ZERO;

  private static async assertPermission(
    ctx: Ro<RunContext>,
    request: Ro<ArchiveRequest>,
    stats: Ro<Stats>,
  ): Promise<void> {
    await ctx.permission.assert([{
      boundary: ctx.sandbox.boundaryFor(
        request.target.full,
        stats.isDirectory() ? 'directory' : 'file',
      ),
      target: request.target,
    }]);
  }

  private static async sourceBase(ctx: Ro<RunContext>, directory?: string): Promise<string> {
    if (typeof directory === 'undefined') {
      return ctx.sandbox.root;
    }
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(directory, { allowRoot: true });
    return target.full;
  }

  public async collect(
    ctx: Ro<RunContext>,
    input: Ro<CpioInput>,
    io: Ro<IO>,
  ): Promise<CpioMember[]> {
    const paths: readonly string[] | undefined = input.paths;
    if (typeof paths === 'undefined' || paths.length === this.zero) {
      return [await this.members.buildStdin(
        ctx,
        input,
        io,
      )];
    }
    const base: string = await CpioSourceCollector.sourceBase(ctx, input.directory);
    const entries: CpioMember[] = [];
    await ctx.tasks.eachSequential(paths, async (requested: string): Promise<void> => {
      entries.push(...await this.collectPath(
        ctx,
        base,
        requested,
      ));
    });
    return entries;
  }

  private async collectEntry(
    ctx: Ro<RunContext>,
    base: string,
    requested: string,
  ): Promise<CpioSourceEntry> {
    const request: ArchiveRequest = await this.requests.resolve(ctx, requested);
    const stats: Stats = request.stats;
    await CpioSourceCollector.assertPermission(
      ctx,
      request,
      stats,
    );
    const name: string = this.sourceNames.name(
      requested,
      request.target.full,
      base,
      ctx.sandbox.root,
    );
    const entry: CpioMember = await this.members.buildPath(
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

  private async collectPath(
    ctx: Ro<RunContext>,
    base: string,
    requested: string,
  ): Promise<CpioMember[]> {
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

  private async directoryChildren(
    ctx: Ro<RunContext>,
    target: Ro<ResolvedTarget>,
    name: string,
  ): Promise<CpioMember[]> {
    const walker: ConcurrentArchiveMemberWalker = new ConcurrentArchiveMemberWalker(ctx.runtime);
    const children: SourceMember[] = await walker.walk(target.full, name, {
      concurrency: ctx.concurrency,
      signal: ctx.signal,
    });
    return await ctx.tasks.map({
      items: children,
      mapper: async (child: Ro<SourceMember>): Promise<CpioMember> => await this.members.buildPath(
        ctx,
        child.full,
        child.name,
        child.stats,
      ),
      signal: ctx.signal,
    });
  }
}
