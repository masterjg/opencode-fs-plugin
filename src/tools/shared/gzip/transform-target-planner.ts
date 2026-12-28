import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TransformMode } from './transform-mode.js';
import type { TransformTargetPlanning } from './transform-target-planning.js';
import type { TransformTask } from './transform-task.js';

/** Resolves transform task sources and write destinations inside the sandbox. */
export class TransformTargetPlanner implements TransformTargetPlanning {
  private readonly absent: undefined = NO_VALUE;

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
