import type { SignalChecking as AbortSignalChecking } from '@/core/runtime/abort/signal-checking.js';
import type { Executor as AttemptExecutor } from '@/tools/system/command/attempt/executor.js';
import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import type { Runner as CagedRunner } from '@/tools/system/command/caged/runner.js';
import type { Attempt as NetworkAttempt } from '@/tools/system/command/network/attempt.js';
import type { DeciderFactory as NetworkDeciderFactory } from '@/tools/system/command/network/decider-factory.js';
import { UnsupportedError as ProxyUnsupportedError } from '@/tools/system/command/proxy/unsupported-error.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/**
 * Executes one proxied attempt and falls back to networking off on proxy gaps.
 */
export class Attempt implements AttemptExecutor {
  private readonly caged: Ro<CagedRunner>;

  private readonly decision: {
    readonly aborts: Ro<AbortSignalChecking>;
    readonly deciders: Ro<NetworkDeciderFactory>;
  };

  /**
   * Creates the attempt instance.
   *
   * @param aborts The aborts input.
   * @param caged The caged input.
   * @param deciders The deciders input.
   */
  public constructor(
    aborts: Ro<AbortSignalChecking>,
    caged: Ro<CagedRunner>,
    deciders: Ro<NetworkDeciderFactory>,
  ) {
    this.caged = caged;
    this.decision = { aborts, deciders };
  }

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param base The base input.
   * @param assertNetwork The assert network input.
   * @returns The resulting value.
   */
  public readonly execute: AttemptExecutor['execute'] = async (
    ctx,
    base,
    assertNetwork,
  ): Promise<NetworkAttempt> => {
    try {
      this.decision.aborts.check(ctx.signal);
      return {
        mode: 'proxy',
        outcome: await this.caged.run({
          ctx,
          input: {
            ...base,
            network: this.decision.deciders.create(assertNetwork),
          },
        }),
      };
    } catch (error: unknown) {
      if (!(error instanceof ProxyUnsupportedError)) {
        throw error;
      }
      return await this.disabledAttempt(
        ctx,
        base,
        error.message,
      );
    }
  };

  /**
   * Handles the disabled attempt operation.
   *
   * @param ctx The ctx input.
   * @param base The base input.
   * @param reason The reason input.
   * @returns The resulting value.
   */
  private async disabledAttempt(
    ctx: Ro<RunContext>,
    base: Ro<Omit<CagedInput, 'network'>>,
    reason: string,
  ): Promise<NetworkAttempt> {
    this.decision.aborts.check(ctx.signal);
    return {
      mode: 'disabled',
      outcome: await this.caged.run({
        ctx,
        input: base,
      }),
      reason,
    };
  }
}
