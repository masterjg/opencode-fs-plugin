import type { AbortSignalChecking } from '@/core/runtime/abort/abort-signal-checking.js';
import type { ArchiveRequest } from './archive-request.js';
import type { ArchiveRequestResolving } from './archive-request-resolving.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Stats } from 'node:fs';

/** Resolves archive source requests with abort checks and sandbox stats. */
export class SandboxArchiveRequestResolver implements ArchiveRequestResolving {
  private readonly abort: Ro<AbortSignalChecking> = new FsAbortSignalChecker();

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
