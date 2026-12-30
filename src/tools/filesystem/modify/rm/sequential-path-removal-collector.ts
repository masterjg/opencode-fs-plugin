import type { RemovalOutcome } from '@/core/fs/paths/operations/removal-outcome.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/**
 * Collects removed paths and warnings across sequential removals.
 */
export class SequentialPathRemovalCollector {
  private readonly empty: readonly string[] = [];

  /**
   * Removes each requested path in order and aggregates the outcomes.
   *
   * @param ctx The ctx input.
   * @param paths The paths input.
   * @param remove The remove input.
   * @returns The resulting value.
   */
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

  /**
   * Removes each requested path through one remover and aggregates the outcomes.
   *
   * @param context The context input.
   * @param paths The paths input.
   * @param input The input argument.
   * @param remover The remover input.
   * @returns The resulting value.
   */
  public async collectRemoving<TInput>(
    context: Ro<RunContext>,
    paths: readonly string[],
    input: Ro<TInput>,
    remover: Readonly<{
      readonly removeOne: (
        ctx: Ro<RunContext>,
        requestInput: Ro<TInput>,
        requested: string,
      ) => Promise<RemovalOutcome>;
    }>,
  ): Promise<RemovalOutcome> {
    return await this.collect(context, paths, async (
      requested: string,
    ): Promise<RemovalOutcome> => await remover.removeOne(
      context,
      input,
      requested,
    ));
  }
}
