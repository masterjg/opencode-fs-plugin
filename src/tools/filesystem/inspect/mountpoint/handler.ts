import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { ExitCodes } from '@/core/exit-codes.js';
import type { InputTarget } from '@/core/sandbox/targets/input-target.js';
import { MountPointDetector } from '@/core/fs/mount-point-detector.js';
import type { Input as MountpointInput } from '@/tools/filesystem/inspect/mountpoint/input.js';
import type { Status as MountpointStatus } from '@/tools/filesystem/inspect/mountpoint/status.js';
import {
  PermissionCheckingReadTargetResolver,
} from '@/core/sandbox/targets/permission-checking-read-target-resolver.js';
import type { ReadTargetResolver } from '@/core/sandbox/targets/read-target-resolver.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Executes mountpoint checks and reports mount status with quiet support.
 */
export class Handler implements ToolHandler<MountpointInput> {
  private readonly checker: MountPointDetector;

  private readonly resolver: ReadTargetResolver = new PermissionCheckingReadTargetResolver();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Creates the mount point checker with mapped stat errors.
   */
  public constructor() {
    this.checker = new MountPointDetector(new ErrnoErrorNormalizer());
  }

  /**
   * Formats one report line per checked path.
   *
   * @param checked The checked input.
   * @returns The resulting value.
   */
  private static lines(checked: readonly Ro<MountpointStatus>[]): string[] {
    return checked.map(
      (item: Ro<MountpointStatus>): string => `${item.requested} is ${item.mounted ? 'a' : 'not a'} mountpoint`,
    );
  }

  /**
   * Executes one mountpoint request and reports mount status.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<MountpointInput>): Promise<ToolResult> {
    const targets: InputTarget[] = await this.resolver.resolve(ctx, input.paths);
    const checked: MountpointStatus[] = await ctx.tasks.map({
      items: targets,

      /**
       * Handles the mapper operation.
       *
       * @param target The target input.
       * @returns The resulting value.
       */
      mapper: async (target: Ro<InputTarget>): Promise<MountpointStatus> => ({
        mounted: await this.checker.isMountPoint(target.full, ctx.runtime),
        requested: target.requested,
      }),
      signal: ctx.signal,
    });
    const allMounted: boolean = checked.every((item: Ro<MountpointStatus>): boolean => item.mounted);
    const lines: string[] = input.quiet ?? false ? [] : Handler.lines(checked);
    const text: string = lines.length > CollectionSizes.empty ? `${lines.join('\n')}\n` : '';
    return this.results.text(
      text,
      { mountpoints: allMounted },
      allMounted ? ExitCodes.success : ExitCodes.failure,
    );
  }
}
