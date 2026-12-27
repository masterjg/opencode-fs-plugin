import * as path from 'node:path';
import type { ArchiveSourcePermissionChecking } from './archive-source-permission-checking.js';
import type { PermissionEntry } from '@/core/permissions/permission-entry.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SourceMember } from './source-member.js';

/** Asserts permissions for all archive source members and the output archive. */
export class SourceArchivePermissionChecker implements ArchiveSourcePermissionChecking {
  private readonly nodePath: typeof path = path;

  public async check(
    ctx: Ro<RunContext>,
    members: Ro<readonly SourceMember[]>,
    archive: Ro<ResolvedTarget>,
  ): Promise<void> {
    const entries: PermissionEntry[] = await ctx.tasks.map({
      items: members,
      mapper: async (member: Ro<SourceMember>): Promise<PermissionEntry> => ({
        boundary: member.stats.isDirectory()
          ? member.full
          : this.nodePath.dirname(member.full),
        target: await ctx.sandbox.resolveExisting(member.full, { allowRoot: true }),
      }),
      signal: ctx.signal,
    });
    entries.push({
      boundary: this.nodePath.dirname(archive.full),
      target: archive,
    });
    await ctx.permission.assert(entries);
  }
}
