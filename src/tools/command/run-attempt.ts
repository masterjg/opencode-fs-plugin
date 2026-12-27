import type { AbortAsserter } from './abort-asserter.js';
import type { AttemptExecutor } from './attempt-executor.js';
import type { CagedInput } from './caged-input.js';
import type { CagedRunner } from './caged-runner.js';
import type { NetworkAttempt } from './network-attempt.js';
import type { NetworkDeciderFactory } from './network-decider-factory.js';
import { ProxyUnsupportedError } from './proxy-unsupported-error.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Executes one proxied attempt and falls back to networking off on proxy gaps. */
export class RunAttempt implements AttemptExecutor {
  private readonly aborts: Ro<AbortAsserter>;

  private readonly caged: Ro<CagedRunner>;

  private readonly deciders: Ro<NetworkDeciderFactory>;

  public constructor(
    aborts: Ro<AbortAsserter>,
    caged: Ro<CagedRunner>,
    deciders: Ro<NetworkDeciderFactory>,
  ) {
    this.aborts = aborts;
    this.caged = caged;
    this.deciders = deciders;
  }

  public async execute(
    ctx: Ro<RunContext>,
    base: Ro<Omit<CagedInput, 'network'>>,
    assertNetwork: (resource: string) => Promise<void>,
  ): Promise<NetworkAttempt> {
    try {
      return await this.runProxy(
        ctx,
        base,
        assertNetwork,
      );
    } catch (error: unknown) {
      if (!(error instanceof ProxyUnsupportedError)) {
        throw error;
      }
      this.aborts.assert(ctx.signal);
      return {
        mode: 'disabled',
        outcome: await this.caged.run({
          ctx,
          input: base,
        }),
        reason: error.message,
      };
    }
  }

  private async runProxy(
    ctx: Ro<RunContext>,
    base: Ro<Omit<CagedInput, 'network'>>,
    assertNetwork: (resource: string) => Promise<void>,
  ): Promise<NetworkAttempt> {
    this.aborts.assert(ctx.signal);
    return {
      mode: 'proxy',
      outcome: await this.caged.run({
        ctx,
        input: {
          ...base,
          network: this.deciders.create(assertNetwork),
        },
      }),
    };
  }
}
