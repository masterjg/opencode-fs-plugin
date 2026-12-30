import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import {
  FilesystemFormatter as StatFilesystemFormatter,
} from '@/tools/filesystem/inspect/stat/filesystem-formatter.js';
import { Formatter as StatFormatter } from '@/tools/filesystem/inspect/stat/formatter.js';
import type { Input as StatInput } from '@/tools/filesystem/inspect/stat/input.js';
import { MountPointResolver as StatMountPointResolver } from '@/tools/filesystem/inspect/stat/mount-point-resolver.js';
import type { Stats } from 'node:fs';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Handles stat path resolution, permission assertions, and status formatting.
 */
export class Handler implements ToolHandler<StatInput> {
  private readonly aliases: AliasInputResolver = new AliasInputResolver();

  private readonly mounts: StatMountPointResolver = new StatMountPointResolver();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Reads a symlink target when the stats describe one.
   *
   * @param ctx The ctx input.
   * @param full The full input.
   * @param stats The stats input.
   * @returns The resulting value.
   */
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

  /**
   * Resolves one requested path with or without symlink following.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param requested The requested input.
   * @returns The resulting value.
   */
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

  /**
   * Executes one stat request over its required paths.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<StatInput>): Promise<ToolResult> {
    const paths: readonly string[] = this.aliases.requiredPaths(input, 'stat');

    /**
     * Resolves the configured value.
     *
     * @param requested The requested input.
     * @returns The resulting value.
     */
    const resolve = async (requested: string): Promise<ResolvedTarget> => await Handler.resolveTarget(
      ctx,
      input,
      requested,
    );
    const targets: ResolvedTarget[] = await ctx.tasks.map({
      items: paths,
      mapper: resolve,
      signal: ctx.signal,
    });
    await ctx.permission.assert(targets.map(
      (target: ResolvedTarget): PermissionEntry => ({ boundary: target.full, target }),
    ));
    const blocks: string[] = await ctx.tasks.map({
      items: targets,

      /**
       * Handles the mapper operation.
       *
       * @param target The target input.
       * @returns The resulting value.
       */
      mapper: async (target: ResolvedTarget): Promise<string> => await this.formatTarget(
        ctx,
        input,
        target,
      ),
      signal: ctx.signal,
    });
    const separator: string = typeof input.format === 'undefined' ? '\n' : '';
    return this.results.text(blocks.join(separator), { paths });
  }

  /**
   * Resolves metadata and formats one stat target.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param target The target input.
   * @returns The resulting value.
   */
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
    const link: string | undefined = await Handler.readLink(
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
