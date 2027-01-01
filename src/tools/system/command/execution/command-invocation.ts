import type { Buf } from '@/core/readonly/buf.js';
import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import { CleanupErrorTolerator } from '@/core/jobs/waiting/cleanup-error-tolerator.js';
import type { Input as CommandInput } from '@/tools/system/command/surface/input.js';
import type { Report as CommandReport } from '@/tools/system/command/execution/report.js';
import type { IO } from '@/core/contracts/io.js';
import type { Attempt as NetworkAttempt } from '@/tools/system/command/network/attempt.js';
import type { PreparedCagedCommand } from '@/tools/system/command/execution/prepared-caged-command.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

const DEFAULT_TIMEOUT_MS: number = 120_000;

/**
 * Builds caged inputs, reports, and cleanup for one command invocation.
 */
export class CommandInvocation {
  /**
   * Default wall-clock budget for one command invocation.
   */
  public static readonly defaultTimeoutMs: number = DEFAULT_TIMEOUT_MS;

  /**
   * Builds the caged runner input without the network approval.
   *
   * @param input The input argument.
   * @param prepared The prepared argument.
   * @param inputData The input data argument.
   * @returns The resulting value.
   */
  public static cagedInput(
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

  /**
   * Removes the temporary directory while tolerating cleanup errors.
   *
   * @param ctx The ctx input.
   * @param tempDir The temp dir input.
   */
  public static async cleanup(ctx: Ro<RunContext>, tempDir: string): Promise<void> {
    const cleanup = new CleanupErrorTolerator();
    await cleanup.tolerate(async (): Promise<void> => {
      await ctx.runtime.fs.rm(tempDir, { force: true, recursive: true });
    });
  }

  /**
   * Derives a context whose signal aborts when the parent signals or the
   * timeout elapses, bounding permission waits as well as child runtime.
   * The returned release function detaches the timer and parent listener.
   *
   * @param ctx The ctx input.
   * @param timeoutMs The timeout ms input.
   * @returns The derived context and its release function.
   */
  public static deadlineContext(
    ctx: Ro<RunContext>,
    timeoutMs: number,
  ): readonly [Ro<RunContext>, () => void] {
    const controller: AbortController = new AbortController();

    /**
     * Forwards abort to the derived controller.
     */
    const onAbort: () => void = (): void => controller.abort();
    if (ctx.signal.aborted) {
      controller.abort();
    } else {
      ctx.signal.addEventListener(
        'abort',
        onAbort,
        { once: true },
      );
    }
    const timer: NodeJS.Timeout = ctx.runtime.setTimeout(onAbort, timeoutMs);

    /**
     * Detaches the timer and parent listener.
     */
    const release: () => void = (): void => {
      ctx.runtime.clearTimeout(timer);
      ctx.signal.removeEventListener('abort', onAbort);
    };
    return [{ ...ctx, signal: controller.signal }, release];
  }

  /**
   * Builds the execution report from prepared state and the attempt.
   *
   * @param prepared The prepared input.
   * @param attempt The attempt input.
   * @param io The io input.
   * @returns The resulting value.
   */
  public static report(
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
}
