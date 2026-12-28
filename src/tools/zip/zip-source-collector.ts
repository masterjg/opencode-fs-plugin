import * as path from 'node:path';
import type { ArchiveRequest } from '@/tools/shared/archive/archive-request.js';
import type { ArchiveRequestResolving } from '@/tools/shared/archive/archive-request-resolving.js';
import { ConcurrentArchiveMemberWalker } from '@/tools/shared/archive/concurrent-archive-member-walker.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SandboxArchiveRequestResolver } from '@/tools/shared/archive/sandbox-archive-request-resolver.js';
import type { SourceMember } from '@/tools/shared/archive/source-member.js';
import type { ZipMember } from '@/tools/shared/zip/zip-member.js';
import type { ZipSourceCollecting } from './zip-source-collecting.js';

/** Collects requested zip inputs by basename and recursive directory walk. */
export class ZipSourceCollector implements ZipSourceCollecting {
  private readonly abort: FsAbortSignalChecker = new FsAbortSignalChecker();

  private readonly requests: Ro<ArchiveRequestResolving> = new SandboxArchiveRequestResolver();

  public async collect(
    ctx: Ro<RunContext>,
    requestedPaths: Ro<readonly string[]>,
  ): Promise<ZipMember[]> {
    const members: ZipMember[] = [];
    const walker: ConcurrentArchiveMemberWalker = new ConcurrentArchiveMemberWalker(ctx.runtime);
    await ctx.tasks.eachSequential(requestedPaths, async (requested: string): Promise<void> => {
      this.abort.check(ctx.signal);
      const resolved: ArchiveRequest = await this.requests.resolve(ctx, requested);
      const base: string = path.basename(path.resolve(requested));
      const member: SourceMember = {
        full: resolved.target.full,
        name: base,
        stats: resolved.stats,
      };
      members.push(member);
      if (!resolved.stats.isDirectory()) {
        return;
      }
      const children: SourceMember[] = await walker.walk(resolved.target.full, base, {
        concurrency: ctx.concurrency,
        signal: ctx.signal,
      });
      members.push(...children);
    });
    return members;
  }
}
