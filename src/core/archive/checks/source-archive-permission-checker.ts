import * as path from 'node:path';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SourceMember } from '@/core/archive/members/source-member.js';

/**
 * Asserts permissions for all archive source members and the output archive.
 */
export class SourceArchivePermissionChecker {
  private readonly nodePath: typeof path = path;

  /**
   * Checks the configured value.
   *
   * @param ctx The ctx input.
   * @param members The members input.
   * @param archive The archive input.
   */
  public async check(
    ctx: Ro<RunContext>,
    members: Ro<readonly SourceMember[]>,
    archive: Ro<ResolvedTarget>,
  ): Promise<void> {
    const entries: PermissionEntry[] = await ctx.tasks.map({
      items: members,

      /**
       * Handles the mapper operation.
       *
       * @param member The member input.
       * @returns The resulting value.
       */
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
