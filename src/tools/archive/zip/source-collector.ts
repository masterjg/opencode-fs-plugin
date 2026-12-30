import * as path from 'node:path';
import type { Request as ArchiveRequest } from '@/core/archive/shared/request.js';
import { ConcurrentArchiveMemberWalker } from '@/core/archive/members/concurrent-archive-member-walker.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SandboxArchiveRequestResolver } from '@/core/archive/extraction/sandbox-archive-request-resolver.js';
import type { SourceMember } from '@/core/archive/members/source-member.js';

/**
 * Collects requested zip inputs by basename and recursive directory walk.
 */
export class SourceCollector {
  private readonly abort: FsAbortSignalChecker = new FsAbortSignalChecker();

  private readonly requests: SandboxArchiveRequestResolver = new SandboxArchiveRequestResolver();

  /**
   * Collects the configured value.
   *
   * @param ctx The ctx input.
   * @param requestedPaths The requested paths input.
   * @returns The resulting value.
   */
  public async collect(
    ctx: Ro<RunContext>,
    requestedPaths: Ro<readonly string[]>,
  ): Promise<SourceMember[]> {
    const collected: SourceMember[] = [];
    const walker: ConcurrentArchiveMemberWalker = new ConcurrentArchiveMemberWalker(ctx.runtime);

    /**
     * Handles the visit operation.
     *
     * @param requested The requested input.
     */
    const visit = async (requested: string): Promise<void> => {
      collected.push(...await this.collectRequest(
        ctx,
        requested,
        walker,
      ));
    };
    await ctx.tasks.eachSequential(requestedPaths, visit);
    return collected;
  }

  /**
   * Collects the request.
   *
   * @param ctx The ctx input.
   * @param requested The requested input.
   * @param walker The walker input.
   * @returns The resulting value.
   */
  private async collectRequest(
    ctx: Ro<RunContext>,
    requested: string,
    walker: Ro<ConcurrentArchiveMemberWalker>,
  ): Promise<SourceMember[]> {
    this.abort.check(ctx.signal);
    const resolved: ArchiveRequest = await this.requests.resolve(ctx, requested);
    const base: string = path.basename(path.resolve(requested));
    const member: SourceMember = {
      full: resolved.target.full,
      name: base,
      stats: resolved.stats,
    };
    if (!resolved.stats.isDirectory()) {
      return [member];
    }
    const children: SourceMember[] = await walker.walk(resolved.target.full, base, {
      concurrency: ctx.concurrency,
      signal: ctx.signal,
    });
    return [member, ...children];
  }
}
