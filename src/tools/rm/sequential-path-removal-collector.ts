import type { PathRemovalCollecting } from './path-removal-collecting.js';
import type { RemovalOutcome } from './removal-outcome.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Collects removed paths and warnings across sequential removals. */
export class SequentialPathRemovalCollector implements PathRemovalCollecting {
  private readonly empty: readonly string[] = [];

  /** Removes each requested path in order and aggregates the outcomes. */
  public async collect(
    ctx: Ro<RunContext>,
    paths: readonly string[],
    remove: (requested: string) => Promise<RemovalOutcome>,
  ): Promise<RemovalOutcome> {
    const removed: string[] = [...this.empty];
    const warnings: string[] = [...this.empty];
    await ctx.tasks.eachSequential(paths, async (requested: string): Promise<void> => {
      const outcome: RemovalOutcome = await remove(requested);
      removed.push(...outcome.removed);
      warnings.push(...outcome.warnings);
    });
    return { removed, warnings };
  }
}
