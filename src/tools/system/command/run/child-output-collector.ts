import type { Watch as AbortWatch } from '@/core/runtime/abort/watch.js';
import type { Child as CagedChild } from '@/tools/system/command/caged/child.js';
import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import { CagedOutcomeBuilder } from '@/tools/system/command/run/caged-outcome-builder.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { ExecOutcome } from '@/tools/system/command/execution/exec-outcome.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Mode as NetworkMode } from '@/tools/system/command/network/mode.js';
import { PausableDeadline } from '@/core/runtime/abort/pausable-deadline.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SpawnOutcome } from '@/tools/system/command/execution/internals/spawn-outcome.js';

/**
 * Collects one caged child process output under the pausable deadline.
 */
export class ChildOutputCollector {
  private readonly errors: Ro<ErrorNormalizer>;

  private readonly outcomes: CagedOutcomeBuilder;

  /**
   * Creates the child output collector instance.
   *
   * @param outcomes The outcomes input.
   * @param errors The errors input.
   */
  public constructor(outcomes: CagedOutcomeBuilder, errors: Ro<ErrorNormalizer>) {
    this.outcomes = outcomes;
    this.errors = errors;
  }

  /**
   * Starts child output and races it against the deadline, killing the
   * child and marking the outcome timed out when the budget expires.
   *
   * @param child The child input.
   * @param input The input argument.
   * @param deadline The deadline input.
   * @returns The resulting value.
   */
  private static async settledOutput(
    child: Ro<CagedChild>,
    input: Ro<CagedInput>,
    deadline: Ro<PausableDeadline>,
  ): Promise<SpawnOutcome> {
    const output: Promise<SpawnOutcome> = child.output({
      ...typeof input.input === 'undefined' ? {} : { input: Buffer.from(input.input) },
    });
    const raced: SpawnOutcome | undefined = await deadline.settle(
      output,
      (): void => {
        child.kill();
      },
    );
    return typeof raced === 'undefined'
      ? { ...await output, timedOut: true }
      : raced;
  }

  /**
   * Collects the child output, failing closed on abort or spawn errors.
   *
   * @param ctx The ctx input.
   * @param child The child input.
   * @param input The input argument.
   * @param watch The watch input.
   * @returns The resulting value.
   */
  public async collect(
    ctx: Ro<RunContext>,
    child: Ro<CagedChild>,
    input: Ro<CagedInput>,
    watch: Ro<AbortWatch>,
  ): Promise<ExecOutcome> {
    const mode: NetworkMode = CagedOutcomeBuilder.networkMode(input);
    try {
      return await this.outputOutcome(
        ctx,
        child,
        input,
        mode,
        watch,
      );
    } catch (error: unknown) {
      if (watch.aborted()) {
        return CagedOutcomeBuilder.failed(mode);
      }
      throw new FsError(`exec failed: ${this.errors.message(error)}`, 'unsupported');
    } finally {
      child.close();
    }
  }

  /**
   * Handles the output outcome operation.
   *
   * @param ctx The ctx input.
   * @param child The child input.
   * @param input The input argument.
   * @param mode The mode input.
   * @param watch The watch input.
   * @returns The resulting value.
   */
  private async outputOutcome(
    ctx: Ro<RunContext>,
    child: Ro<CagedChild>,
    input: Ro<CagedInput>,
    mode: NetworkMode,
    watch: Ro<AbortWatch>,
  ): Promise<ExecOutcome> {
    const deadline: PausableDeadline = new PausableDeadline(
      ctx.runtime,
      input.timeoutMs,
      ctx.pendingAsks,
    );
    try {
      const out: SpawnOutcome = await ChildOutputCollector.settledOutput(
        child,
        input,
        deadline,
      );
      return await this.outcomes.from(
        out,
        child,
        {
          mode,
          watch,
        },
      );
    } finally {
      deadline.dispose();
    }
  }
}
