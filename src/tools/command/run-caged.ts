import type { AbortWatch } from './abort-watch.js';
import type { AbortWatchFactory } from './abort-watch-factory.js';
import type { CagedCage } from './caged-cage.js';
import type { CagedChild } from './caged-child.js';
import type { CagedInput } from './caged-input.js';
import type { CagedPlan } from './caged-plan.js';
import type { CagedRunner } from './caged-runner.js';
import type { CageFactory } from './cage-factory.js';
import type { ChildEnvProvider } from './child-env-provider.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import type { ExecOutcome } from './exec-outcome.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { NetworkMode } from './network-mode.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SpawnOutcome } from './spawn-outcome.js';
import type { ViolationListFilter } from './violation-list-filter.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const ABORTED_EXIT_CODE: number = 130;
const TIMEOUT_EXIT_CODE: number = 124;

/** Spawns, watches, and collects one caged child process. */
export class RunCaged implements CagedRunner {
  private readonly cages: Ro<CageFactory>;

  private readonly env: Ro<ChildEnvProvider>;

  private readonly errors: Ro<ErrorNormalizer>;

  private readonly violations: Ro<ViolationListFilter>;

  private readonly watches: Ro<AbortWatchFactory>;

  public constructor(
    cages: Ro<CageFactory>,
    env: Ro<ChildEnvProvider>,
    watches: Ro<AbortWatchFactory>,
    violations: Ro<ViolationListFilter>,
    errors: Ro<ErrorNormalizer>,
  ) {
    this.cages = cages;
    this.env = env;
    this.watches = watches;
    this.violations = violations;
    this.errors = errors;
  }

  private static failedOutcome(mode: NetworkMode): ExecOutcome {
    return {
      aborted: true,
      exitCode: ABORTED_EXIT_CODE,
      networkMode: mode,
      signal: null,
      stderr: Buffer.alloc(ZERO),
      stdout: Buffer.alloc(ZERO),
      timedOut: false,
      violations: [],
    };
  }

  private static networkMode(input: Ro<CagedInput>): NetworkMode {
    return typeof input.network === 'undefined' ? 'disabled' : 'proxy';
  }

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

  private async collectChildOutput(
    child: Ro<CagedChild>,
    input: Ro<CagedInput>,
    watch: Ro<AbortWatch>,
  ): Promise<ExecOutcome> {
    const mode: NetworkMode = RunCaged.networkMode(input);
    try {
      const out: SpawnOutcome = await child.output({
        timeout: input.timeoutMs,
        ...typeof input.input === 'undefined' ? {} : { input: Buffer.from(input.input) },
      });
      return await this.outcomeFrom(
        out,
        child,
        {
          mode,
          watch,
        },
      );
    } catch (error: unknown) {
      if (watch.aborted()) {
        return RunCaged.failedOutcome(mode);
      }
      throw new FsError(`exec failed: ${this.errors.message(error)}`, 'unsupported');
    } finally {
      child.close();
    }
  }

  private async launchChild(
    cage: Ro<CagedCage>,
    input: Ro<CagedInput>,
    env: Ro<Record<string, string>>,
    watch: Ro<AbortWatch>,
  ): Promise<CagedChild> {
    if (watch.aborted()) {
      throw new FsError('exec interrupted.', 'interrupted');
    }
    const child: CagedChild = await this.spawnChild(
      cage,
      input,
      env,
      watch,
    );
    if (watch.aborted()) {
      child.kill();
    }
    return child;
  }

  private async outcomeFrom(
    out: Ro<SpawnOutcome>,
    child: Ro<CagedChild>,
    state: Ro<{ readonly mode: NetworkMode; readonly watch: Ro<AbortWatch> }>,
  ): Promise<ExecOutcome> {
    const violations = this.violations.filter(await child.violations());
    let exitCode: number = out.exitCode ?? ONE;
    if (out.timedOut) {
      exitCode = TIMEOUT_EXIT_CODE;
    } else if (state.watch.aborted()) {
      exitCode = ABORTED_EXIT_CODE;
    }
    return {
      aborted: state.watch.aborted(),
      exitCode,
      networkMode: state.mode,
      signal: out.signal,
      stderr: out.stderr,
      stdout: out.stdout,
      timedOut: out.timedOut,
      violations: [...violations],
    };
  }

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

  private async spawnChild(
    cage: Ro<CagedCage>,
    input: Ro<CagedInput>,
    env: Ro<Record<string, string>>,
    watch: Ro<AbortWatch>,
  ): Promise<CagedChild> {
    try {
      return await cage.spawn([input.executable.path, ...input.args], {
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
  }
}
