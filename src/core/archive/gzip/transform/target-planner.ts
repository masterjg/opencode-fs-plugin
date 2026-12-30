import { NO_VALUE } from '@/core/no-value.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Mode as TransformMode } from '@/core/archive/gzip/transform/mode.js';
import type { Task as TransformTask } from '@/core/archive/gzip/transform/task.js';

/**
 * Resolves transform task sources and write destinations inside the sandbox.
 */
export class TargetPlanner {
  private readonly absent: undefined = NO_VALUE;

  /**
   * Handles the plan operation.
   *
   * @param ctx The ctx input.
   * @param paths The paths input.
   * @param stdout The stdout input.
   * @param mode The mode input.
   * @returns The resulting value.
   */
  public async plan(
    ctx: Ro<RunContext>,
    paths: readonly string[],
    stdout: boolean,
    mode: Ro<TransformMode>,
  ): Promise<TransformTask[]> {
    const targets: TransformTask[] = [];
    await ctx.tasks.eachSequential(paths, async (requested: string): Promise<void> => {
      const outputPath: string | undefined = stdout
        ? this.absent
        : mode.destination(requested);
      const source: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
      const destination: ResolvedTarget = typeof outputPath === 'undefined'
        ? source
        : await ctx.sandbox.resolveForWrite(outputPath);
      targets.push({
        destination,
        requested,
        source,
      });
    });
    return targets;
  }
}
