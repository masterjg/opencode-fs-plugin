import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { InputTarget } from '@/core/sandbox/input-target.js';
import type { MountPointChecker } from '@/tools/mountpoint/mount-point-checker.js';
import { MountPointDetector } from '@/tools/mountpoint/mount-point-detector.js';
import type { MountpointInput } from '@/tools/mountpoint/mountpoint-input.js';
import type { MountpointStatus } from '@/tools/mountpoint/mountpoint-status.js';
import { ONE } from '@/core/support/numbers/one.js';
import { PermissionCheckingReadTargetResolver } from '@/core/sandbox/permission-checking-read-target-resolver.js';
import type { ReadTargetResolver } from '@/core/sandbox/read-target-resolver.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Executes mountpoint checks and reports mount status with quiet support. */
export class MountpointHandler implements ToolHandler<MountpointInput> {
  private readonly checker: MountPointChecker;

  private readonly resolver: ReadTargetResolver = new PermissionCheckingReadTargetResolver();

  private readonly results: ResultFactory = new BufferResultFactory();

  /** Creates the mount point checker with mapped stat errors. */
  public constructor() {
    this.checker = new MountPointDetector(new ErrnoErrorNormalizer());
  }

  /** Formats one report line per checked path. */
  private static lines(checked: readonly Ro<MountpointStatus>[]): string[] {
    return checked.map(
      (item: Ro<MountpointStatus>): string => `${item.requested} is ${item.mounted ? 'a' : 'not a'} mountpoint`,
    );
  }

  /** Executes one mountpoint request and reports mount status. */
  public async execute(ctx: Ro<RunContext>, input: Ro<MountpointInput>): Promise<ToolResult> {
    const targets: InputTarget[] = await this.resolver.resolve(ctx, input.paths);
    const checked: MountpointStatus[] = await ctx.tasks.map({
      items: targets,
      mapper: async (target: Ro<InputTarget>): Promise<MountpointStatus> => ({
        mounted: await this.checker.isMountPoint(target.full, ctx.runtime),
        requested: target.requested,
      }),
      signal: ctx.signal,
    });
    const allMounted: boolean = checked.every((item: Ro<MountpointStatus>): boolean => item.mounted);
    const lines: string[] = input.quiet ?? false ? [] : MountpointHandler.lines(checked);
    const text: string = lines.length > ZERO ? `${lines.join('\n')}\n` : '';
    return this.results.text(
      text,
      { mountpoints: allMounted },
      allMounted ? ZERO : ONE,
    );
  }
}
