import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';

import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { PermissionEntry } from '@/core/permissions/permission-entry.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { StatFilesystemFormatter } from './stat-filesystem-formatter.js';
import { StatFormatter } from './stat-formatter.js';
import type { StatInput } from './stat-input.js';
import { StatMountPointResolver } from './stat-mount-point-resolver.js';
import type { Stats } from 'node:fs';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Handles stat path resolution, permission assertions, and status formatting. */
export class StatHandler implements ToolHandler<StatInput> {
  private readonly aliases: AliasInputResolver = new AliasInputResolver();

  private readonly mounts: StatMountPointResolver = new StatMountPointResolver();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  /** Joins stat blocks without doubling an existing trailing newline. */
  private static joinBlocks(blocks: readonly string[]): string {
    let output = '';
    for (const block of blocks) {
      if (output.length > ZERO && !output.endsWith('\n')) {
        output += '\n';
      }
      output += block;
    }
    return output;
  }

  /** Reads a symlink target when the stats describe one. */
  private static async readLink(
    ctx: Ro<RunContext>,
    full: string,
    stats: Ro<Stats>,
  ): Promise<string | undefined> {
    if (!stats.isSymbolicLink()) {
      return NO_VALUE;
    }
    try {
      return await ctx.runtime.fs.readlink(full);
    } catch {
      return NO_VALUE;
    }
  }

  /** Resolves one requested path with or without symlink following. */
  private static async resolveTarget(
    ctx: Ro<RunContext>,
    input: Ro<StatInput>,
    requested: string,
  ): Promise<ResolvedTarget> {
    if (input.follow ?? false) {
      return await ctx.sandbox.resolveFollow(requested);
    }
    return await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
  }

  /** Executes one stat request over its required paths. */
  public async execute(ctx: Ro<RunContext>, input: Ro<StatInput>): Promise<ToolResult> {
    const paths: readonly string[] = this.aliases.requiredPaths(input, 'stat');
    const targets: ResolvedTarget[] = await ctx.tasks.map({
      items: paths,
      mapper: async (requested: string): Promise<ResolvedTarget> => await StatHandler.resolveTarget(
        ctx,
        input,
        requested,
      ),
      signal: ctx.signal,
    });
    await ctx.permission.assert(targets.map(
      (target: ResolvedTarget): PermissionEntry => ({ boundary: target.full, target }),
    ));
    const blocks: string[] = await ctx.tasks.map({
      items: targets,
      mapper: async (target: ResolvedTarget): Promise<string> => await this.formatTarget(
        ctx,
        input,
        target,
      ),
      signal: ctx.signal,
    });
    return this.results.text(StatHandler.joinBlocks(blocks), { paths });
  }

  /** Resolves metadata and formats one stat target. */
  private async formatTarget(
    ctx: Ro<RunContext>,
    input: Ro<StatInput>,
    target: Ro<ResolvedTarget>,
  ): Promise<string> {
    if (input.filesystem ?? false) {
      return await new StatFilesystemFormatter().format(
        ctx.runtime,
        target.requested,
        target.full,
        input,
      );
    }
    const stats: Stats = input.follow ?? false
      ? await ctx.sandbox.stat(target.full, target.requested)
      : await ctx.sandbox.lstat(target.full, target.requested);
    const link: string | undefined = await StatHandler.readLink(
      ctx,
      target.full,
      stats,
    );
    const formatter: StatFormatter = new StatFormatter(ctx.runtime, this.mounts);
    return await formatter.formatEntry({
      full: target.full,
      input,
      link,
      requested: target.requested,
      stats,
    });
  }
}
