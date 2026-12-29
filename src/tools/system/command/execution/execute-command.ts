import { ApproveDeniedPaths } from '../approval/approve-denied-paths.js';
import { ApproveNextRound } from '../approval/approve-next-round.js';
import { AssertNotAborted } from '../guards/assert-not-aborted.js';
import type { AttemptSequence } from '../attempt/sequence.js';
import { BlockedHint } from '../guards/blocked-hint.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BuildChildEnv } from '../build/child-env.js';
import { BuildCommandBody } from '../build/command-body.js';
import { BuildCommandMetadata } from '../build/command-metadata.js';
import { BuildCommandResult } from '../build/command-result.js';
import { BuildPolicy } from '../build/policy.js';
import type { CagedInput } from '../caged/input.js';
import type { CagedRunner } from '../caged/runner.js';
import { CageOptionsFor } from '../cage/options-for.js';
import { CleanupErrorTolerator } from '@/core/jobs/waiting/cleanup-error-tolerator.js';
import type { CommandExecutor } from './executor.js';
import type { CommandInput } from '../surface/input.js';
import type { CommandPreparer } from './preparer.js';
import type { CommandReport } from './report.js';
import type { CommandResult } from './result.js';
import type { CommandResultBuilder } from './result-builder.js';
import { CreateAbortWatch } from '../guards/create-abort-watch.js';
import { CreateCage } from '../guards/create-cage.js';
import { DecideNetwork } from '../approval/decide-network.js';
import { DiscoverExternalPaths } from '../approval/discover-external-paths.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ExistingBoundary } from '../surface/existing-boundary.js';
import { FilterViolations } from '../guards/filter-violations.js';
import type { InputDataResolver } from '../surface/input-data-resolver.js';
import type { IO } from '@/core/contracts/io.js';
import { IsAborted } from '../guards/is-aborted.js';
import { IsSandboxBlocked } from '../surface/is-sandbox-blocked.js';
import { LoadProcageApi } from '../surface/load-procage-api.js';
import type { NetworkAttempt } from '../network/attempt.js';
import { PrepareCommand } from './prepare-command.js';
import type { PreparedCagedCommand } from './prepared-caged-command.js';
import { ProxyGapReason } from '../proxy/gap-reason.js';
import { ResolveInputData } from '../resolve/input-data.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { RunAttempt } from '../run/attempt.js';
import { RunAttempts } from '../run/attempts.js';
import { RunCaged } from '../run/caged.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { UnapprovedPaths } from '../approval/unapproved-paths.js';

const DEFAULT_TIMEOUT_MS: number = 120_000;

interface ExecuteCommandDependencies {
  readonly attempts: Ro<AttemptSequence>;
  readonly input: Ro<InputDataResolver>;
  readonly preparer: Ro<CommandPreparer>;
  readonly result: Ro<CommandResultBuilder>;
}

/** Prepares, executes, cleans up, and reports one command invocation. */
export class ExecuteCommand implements CommandExecutor {
  private readonly dependencies: Ro<ExecuteCommandDependencies>;

  public constructor(dependencies: Ro<ExecuteCommandDependencies>) {
    this.dependencies = dependencies;
  }

  public static create(): ExecuteCommand {
    return new ExecuteCommand({
      attempts: ExecuteCommand.createAttempts(),
      input: new ResolveInputData(new BufferedStreamReader(new ErrnoErrorNormalizer())),
      preparer: new PrepareCommand(),
      result: new BuildCommandResult(
        new BuildCommandMetadata(),
        new BuildCommandBody(new BlockedHint()),
        new IsSandboxBlocked(),
      ),
    });
  }

  private static cagedInput(
    input: Ro<CommandInput>,
    prepared: Ro<PreparedCagedCommand>,
    inputData: Buf | undefined,
  ): Omit<CagedInput, 'network'> {
    return {
      allowed: prepared.network.approved,
      args: [...prepared.args],
      command: prepared.command,
      commandPaths: prepared.commandPaths,
      cwd: prepared.cwd,
      envVars: prepared.envVars,
      executable: prepared.executable,
      externalGlobs: prepared.externalGlobs,
      externalRoots: prepared.externalRoots,
      fileEnvVars: prepared.fileEnvVars,
      input: inputData,
      ...typeof prepared.pathDecider === 'undefined' ? {} : { pathDecider: prepared.pathDecider },
      tempDir: prepared.tempDir,
      timeoutMs: input.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    };
  }

  private static async cleanup(ctx: Ro<RunContext>, tempDir: string): Promise<void> {
    const cleanup = new CleanupErrorTolerator();
    await cleanup.tolerate(async (): Promise<void> => {
      await ctx.runtime.fs.rm(tempDir, { force: true, recursive: true });
    });
  }

  private static createAbortWatches(): CreateAbortWatch {
    return new CreateAbortWatch(new IsAborted());
  }

  private static createAttempts(): AttemptSequence {
    const aborts = new IsAborted();
    const cagedRunner: CagedRunner = ExecuteCommand.createCagedRunner();
    const executor = new RunAttempt(
      new AssertNotAborted(aborts),
      cagedRunner,
      new DecideNetwork(),
    );
    const approver = new ApproveNextRound(
      new ApproveDeniedPaths(new ExistingBoundary()),
      executor,
      new UnapprovedPaths(new DiscoverExternalPaths()),
    );
    return new RunAttempts(executor, approver);
  }

  private static createCagedRunner(): CagedRunner {
    const loader = new LoadProcageApi();
    const cages = new CreateCage(
      loader,
      new BuildPolicy(),
      new CageOptionsFor(),
      new ProxyGapReason(),
    );
    return new RunCaged(
      cages,
      new BuildChildEnv(),
      ExecuteCommand.createAbortWatches(),
      new FilterViolations(),
      new ErrnoErrorNormalizer(),
    );
  }

  private static report(
    prepared: Ro<PreparedCagedCommand>,
    attempt: NetworkAttempt,
    io: Ro<IO>,
  ): CommandReport {
    return {
      attempt,
      invocation: {
        args: prepared.args,
        command: prepared.command,
      },
      io,
      network: prepared.network,
    };
  }

  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<CommandInput>,
    io: Ro<IO>,
  ): Promise<CommandResult> {
    const prepared: PreparedCagedCommand = await this.dependencies.preparer.prepare(ctx, input);
    try {
      const inputData: Buf | undefined = await this.dependencies.input.resolve(input, io);
      const base: Omit<CagedInput, 'network'> = ExecuteCommand.cagedInput(
        input,
        prepared,
        inputData,
      );
      const attempt = await this.dependencies.attempts.run(
        ctx,
        base,
        prepared.network,
      );
      return this.dependencies.result.build(ExecuteCommand.report(
        prepared,
        attempt,
        io,
      ));
    } finally {
      await ExecuteCommand.cleanup(
        ctx,
        prepared.tempDir,
      );
    }
  }
}
