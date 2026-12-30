import type { Watch as AbortWatch } from '@/core/runtime/abort/watch.js';
import type { ChildEnv as BuildChildEnv } from '@/tools/system/command/build/child-env.js';
import type { Cage as CagedCage } from '@/tools/system/command/caged/cage.js';
import type { Child as CagedChild } from '@/tools/system/command/caged/child.js';
import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import { CagedOutcomeBuilder } from '@/tools/system/command/run/caged-outcome-builder.js';
import type { Plan as CagedPlan } from '@/tools/system/command/caged/plan.js';
import type { Runner as CagedRunner } from '@/tools/system/command/caged/runner.js';
import type { Factory as CageFactory } from '@/tools/system/command/cage/factory.js';
import type { CreateAbortWatch } from '@/tools/system/command/guards/create-abort-watch.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { ExecOutcome } from '@/tools/system/command/execution/exec-outcome.js';
import type { FilterViolations } from '@/tools/system/command/guards/filter-violations.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Mode as NetworkMode } from '@/tools/system/command/network/mode.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SpawnOutcome } from '@/tools/system/command/execution/internals/spawn-outcome.js';

/**
 * Spawns, watches, and collects one caged child process.
 */
export class Caged implements CagedRunner {
  private readonly cages: Ro<CageFactory>;

  private readonly env: Ro<BuildChildEnv>;

  private readonly errors: Ro<ErrorNormalizer>;

  private readonly outcomes: CagedOutcomeBuilder;

  private readonly watches: Ro<CreateAbortWatch>;

  /**
   * Creates the caged instance.
   *
   * @param cages The cages input.
   * @param env The env input.
   * @param watches The watches input.
   * @param violations The violations input.
   * @param errors The errors input.
   */
  public constructor(
    cages: Ro<CageFactory>,
    env: Ro<BuildChildEnv>,
    watches: Ro<CreateAbortWatch>,
    violations: Ro<FilterViolations>,
    errors: Ro<ErrorNormalizer>,
  ) {
    this.cages = cages;
    this.env = env;
    this.watches = watches;
    this.outcomes = new CagedOutcomeBuilder(violations);
    this.errors = errors;
  }

  /**
   * Runs the configured value.
   *
   * @param plan The plan input.
   * @returns The resulting value.
   */
  public async run(plan: Ro<CagedPlan>): Promise<ExecOutcome> {
    const cage: CagedCage = await this.cages.create(plan);
    const env: Record<string, string> = this.env.build(plan);
    return await this.spawnAndCollect(
      plan.ctx,
      cage,
      env,
      plan.input,
    );
  }

  /**
   * Collects the child output.
   *
   * @param child The child input.
   * @param input The input argument.
   * @param watch The watch input.
   * @returns The resulting value.
   */
  private async collectChildOutput(
    child: Ro<CagedChild>,
    input: Ro<CagedInput>,
    watch: Ro<AbortWatch>,
  ): Promise<ExecOutcome> {
    const mode: NetworkMode = CagedOutcomeBuilder.networkMode(input);
    try {
      const out: SpawnOutcome = await child.output({
        timeout: input.timeoutMs,
        ...typeof input.input === 'undefined' ? {} : { input: Buffer.from(input.input) },
      });
      return await this.outcomes.from(
        out,
        child,
        {
          mode,
          watch,
        },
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
   * Handles the launch child operation.
   *
   * @param cage The cage input.
   * @param input The input argument.
   * @param env The env input.
   * @param watch The watch input.
   * @returns The resulting value.
   */
  private async launchChild(
    cage: Ro<CagedCage>,
    input: Ro<CagedInput>,
    env: Ro<Record<string, string>>,
    watch: Ro<AbortWatch>,
  ): Promise<CagedChild> {
    if (watch.aborted()) {
      throw new FsError('exec interrupted.', 'interrupted');
    }
    let child: CagedChild;
    try {
      child = await cage.spawn([input.executable.path, ...input.args], {
        cwd: input.cwd,
        env: { ...env },
        stdin: typeof input.input !== 'undefined',
      });
    } catch (error: unknown) {
      if (watch.aborted()) {
        throw new FsError('exec interrupted.', 'interrupted');
      }
      throw new FsError(`exec spawn failed: ${this.errors.message(error)}`, 'unsupported');
    }
    if (watch.aborted()) {
      child.kill();
    }
    return child;
  }

  /**
   * Handles the spawn and collect operation.
   *
   * @param ctx The ctx input.
   * @param cage The cage input.
   * @param env The env input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private async spawnAndCollect(
    ctx: Ro<RunContext>,
    cage: Ro<CagedCage>,
    env: Ro<Record<string, string>>,
    input: Ro<CagedInput>,
  ): Promise<ExecOutcome> {
    let child: CagedChild | undefined;
    const watch: AbortWatch = this.watches.watch(ctx, (): void => {
      child?.kill();
    });
    try {
      child = await this.launchChild(
        cage,
        input,
        env,
        watch,
      );
      return await this.collectChildOutput(
        child,
        input,
        watch,
      );
    } finally {
      watch.stop();
    }
  }
}
