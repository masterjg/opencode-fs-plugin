import type { SignalChecking as AbortSignalChecking } from '@/core/runtime/abort/signal-checking.js';
import type { Request as ArchiveRequest } from '@/core/archive/shared/request.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Stats } from 'node:fs';

/**
 * Resolves archive source requests with abort checks and sandbox stats.
 */
export class SandboxArchiveRequestResolver {
  private readonly abort: Ro<AbortSignalChecking> = new FsAbortSignalChecker();

  /**
   * Resolves the configured value.
   *
   * @param ctx The ctx input.
   * @param requested The requested input.
   * @returns The resulting value.
   */
  public async resolve(
    ctx: Ro<RunContext>,
    requested: string,
  ): Promise<ArchiveRequest> {
    this.abort.check(ctx.signal);
    const target = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
    const stats: Stats = await ctx.sandbox.lstat(target.full, requested);
    return { stats, target };
  }
}
