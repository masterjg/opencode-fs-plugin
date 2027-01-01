import type { Sequence as AttemptSequence } from '@/tools/system/command/attempt/sequence.js';
import { BlockedHint } from '@/tools/system/command/guards/blocked-hint.js';
import type { Buf } from '@/core/readonly/buf.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { CommandBody as BuildCommandBody } from '@/tools/system/command/build/command-body.js';
import { CommandMetadata as BuildCommandMetadata } from '@/tools/system/command/build/command-metadata.js';
import { CommandResult as BuildCommandResult } from '@/tools/system/command/build/command-result.js';
import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import { CommandComposition } from '@/tools/system/command/execution/internals/command-composition.js';
import type { Executor as CommandExecutor } from '@/tools/system/command/execution/executor.js';
import type { Input as CommandInput } from '@/tools/system/command/surface/input.js';
import { CommandInvocation } from '@/tools/system/command/execution/command-invocation.js';
import type { Preparer as CommandPreparer } from '@/tools/system/command/execution/preparer.js';
import type { Result as CommandResult } from '@/tools/system/command/execution/result.js';
import type { ResultBuilder as CommandResultBuilder } from '@/tools/system/command/execution/result-builder.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { InputDataResolver } from '@/tools/system/command/surface/input-data-resolver.js';
import type { IO } from '@/core/contracts/io.js';
import { IsSandboxBlocked } from '@/tools/system/command/surface/is-sandbox-blocked.js';
import { PrepareCommand } from '@/tools/system/command/execution/prepare-command.js';
import type { PreparedCagedCommand } from '@/tools/system/command/execution/prepared-caged-command.js';
import { InputData as ResolveInputData } from '@/tools/system/command/resolve/input-data.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

interface ExecuteCommandDependencies {
  readonly attempts: Ro<AttemptSequence>;
  readonly input: Ro<InputDataResolver>;
  readonly preparer: Ro<CommandPreparer>;
  readonly result: Ro<CommandResultBuilder>;
}

/**
 * Prepares, executes, cleans up, and reports one command invocation.
 */
export class ExecuteCommand implements CommandExecutor {
  private readonly dependencies: Ro<ExecuteCommandDependencies>;

  /**
   * Creates the execute command instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<ExecuteCommandDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Creates the configured value.
   *
   * @returns The resulting value.
   */
  public static create(): ExecuteCommand {
    return new ExecuteCommand({
      attempts: CommandComposition.attempts(),
      input: new ResolveInputData(new BufferedStreamReader(new ErrnoErrorNormalizer())),
      preparer: new PrepareCommand(),
      result: new BuildCommandResult(
        new BuildCommandMetadata(),
        new BuildCommandBody(new BlockedHint()),
        new IsSandboxBlocked(),
      ),
    });
  }

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<CommandInput>,
    io: Ro<IO>,
  ): Promise<CommandResult> {
    const timeoutMs: number = input.timeoutMs ?? CommandInvocation.defaultTimeoutMs;
    const [deadlineCtx, release] = CommandInvocation.deadlineContext(ctx, timeoutMs);
    try {
      return await this.runWithDeadline(
        deadlineCtx,
        ctx,
        input,
        io,
      );
    } finally {
      release();
    }
  }

  /**
   * Runs one invocation under the derived deadline context.
   *
   * @param deadlineCtx The deadline ctx input.
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
  private async runWithDeadline(
    deadlineCtx: Ro<RunContext>,
    ctx: Ro<RunContext>,
    input: Ro<CommandInput>,
    io: Ro<IO>,
  ): Promise<CommandResult> {
    const prepared: PreparedCagedCommand = await this.dependencies.preparer.prepare(deadlineCtx, input);
    try {
      const inputData: Buf | undefined = await this.dependencies.input.resolve(input, io);
      const base: Omit<CagedInput, 'network'> = CommandInvocation.cagedInput(
        input,
        prepared,
        inputData,
      );
      const attempt = await this.dependencies.attempts.run(
        deadlineCtx,
        base,
        prepared.network,
      );
      return this.dependencies.result.build(CommandInvocation.report(
        prepared,
        attempt,
        io,
      ));
    } finally {
      await CommandInvocation.cleanup(ctx, prepared.tempDir);
    }
  }
}
