import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { Input as DfInput } from '@/tools/filesystem/inspect/df/input.js';
import { RowFormatter as DfRowFormatter } from '@/tools/filesystem/inspect/df/row-formatter.js';
import { SizeFormatter as DfSizeFormatter } from '@/tools/filesystem/inspect/df/size-formatter.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import { ExitCodes } from '@/core/exit-codes.js';
import type { FsCallRunner } from '@/core/fs/paths/operations/fs-call-runner.js';
import type { InputTarget } from '@/core/sandbox/targets/input-target.js';
import type { MountInfo } from '@/core/fs/mountinfo/mount-info.js';
import { Resolver as MountInfoResolver } from '@/core/fs/mountinfo/resolver.js';
import {
  PermissionCheckingReadTargetResolver,
} from '@/core/sandbox/targets/permission-checking-read-target-resolver.js';
import type { ReadTargetResolver } from '@/core/sandbox/targets/read-target-resolver.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { StatsFs } from 'node:fs';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const ACCESS_FALLBACK = 'access';

const DEFAULT_PATH = '.';

/**
 * Executes df requests by resolving targets, reading statfs, and formatting rows.
 */
export class Handler implements ToolHandler<DfInput> {
  private readonly formatter: DfRowFormatter;

  private readonly mounts: MountInfoResolver = new MountInfoResolver();

  private readonly resolver: ReadTargetResolver = new PermissionCheckingReadTargetResolver();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  private readonly runner: FsCallRunner;

  /**
   * Creates the df formatter and error-mapping runner.
   */
  public constructor() {
    const errors = new ErrnoErrorNormalizer();
    this.formatter = new DfRowFormatter(new DfSizeFormatter());
    this.runner = new ErrorMappingFsCallRunner(errors);
  }

  /**
   * Executes one df request and returns newline-terminated table rows.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<DfInput>): Promise<ToolResult> {
    const targets: InputTarget[] = await this.targets(ctx, input);
    const paths: readonly string[] = targets.map((target: InputTarget): string => target.requested);
    const rows: string[] = [DfRowFormatter.header(input)];
    const formatted: string[] = await ctx.tasks.map({
      items: targets,

      /**
       * Handles the mapper operation.
       *
       * @param target The target input.
       * @returns The resulting value.
       */
      mapper: async (target: Ro<InputTarget>): Promise<string> => await this.row(
        ctx,
        target,
        input,
      ),
      signal: ctx.signal,
    });
    rows.push(...formatted);
    return this.results.text(
      `${rows.join('\n')}\n`,
      { paths },
      ExitCodes.success,
    );
  }

  /**
   * Reads statfs for one target and formats its row.
   *
   * @param ctx The ctx input.
   * @param target The target input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private async row(ctx: Ro<RunContext>, target: Ro<InputTarget>, input: Ro<DfInput>): Promise<string> {
    const stats: StatsFs = await this.runner.run(
      async (): Promise<StatsFs> => await ctx.runtime.fs.statfs(target.full),
      ACCESS_FALLBACK,
    );
    const mount: MountInfo | undefined = await this.mounts.resolve(ctx.runtime, target.full);
    return this.formatter.row(
      target.requested,
      stats,
      input,
      mount,
    );
  }

  /**
   * Resolves explicit paths or all mount targets for df -a.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private async targets(ctx: Ro<RunContext>, input: Ro<DfInput>): Promise<InputTarget[]> {
    if ((input.all ?? false) && typeof input.paths === 'undefined') {
      const mounts: readonly MountInfo[] = await this.mounts.all(ctx.runtime);
      const mountPaths: string[] = mounts.map((mount: Ro<MountInfo>): string => mount.target);
      return await this.resolver.resolve(ctx, mountPaths);
    }
    return await this.resolver.resolve(ctx, input.paths ?? [DEFAULT_PATH]);
  }
}
