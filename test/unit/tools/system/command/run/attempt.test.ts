import { expect, it } from 'vitest';
import type { SignalChecking as AbortSignalChecking } from '@/core/runtime/abort/signal-checking.js';
import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import type { Plan as CagedPlan } from '@/tools/system/command/caged/plan.js';
import type { Runner as CagedRunner } from '@/tools/system/command/caged/runner.js';
import { fixtures as commandFixtures } from '@support/tools/system/command/fixtures.js';
import { contextFixture } from '@support/tools/system/command/context-fixture.js';
import type { ExecOutcome } from '@/tools/system/command/execution/exec-outcome.js';
import type { Decider as NetworkDecider } from '@/tools/system/command/network/decider.js';
import type { DeciderFactory as NetworkDeciderFactory } from '@/tools/system/command/network/decider-factory.js';
import { UnsupportedError as ProxyUnsupportedError } from '@/tools/system/command/proxy/unsupported-error.js';
import type { Ro } from '@/core/readonly/ro.js';
import { Attempt as RunAttempt } from '@/tools/system/command/run/attempt.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const base: CagedInput = commandFixtures.cagedInput();

/**
 * Handles the decider operation.
 *
 * @returns The resulting value.
 */
const decider: NetworkDecider = async (): Promise<boolean> => await Promise.resolve(true);

const deciderFactory: NetworkDeciderFactory = {
  /**
   * Creates the configured value.
   *
   * @returns The resulting value.
   */
  create: (): NetworkDecider => decider,
};

const noAbort: AbortSignalChecking = {
  /**
   * Checks the configured value.
   *
   * @param signal The signal input.
   */
  check: (signal: Ro<AbortSignal> | undefined): void => {
    expect(signal).toBeDefined();
  },
};

/**
 * Handles the plain assert operation.
 */
const plainAssert = async (): Promise<void> => await Promise.resolve();

it('runs proxied attempts through the decider factory', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const plans: Ro<CagedPlan>[] = [];
    const outcome = commandFixtures.outcome();
    const caged: CagedRunner = {
      /**
       * Runs the configured value.
       *
       * @param plan The plan input.
       * @returns The resulting value.
       */
      run: async (plan): Promise<ExecOutcome> => {
        await Promise.resolve();
        plans.push(plan);
        return outcome;
      },
    };
    const runner = new RunAttempt(
      noAbort,
      caged,
      deciderFactory,
    );
    const attempt = await runner.execute(
      ctx,
      base,
      plainAssert,
    );
    expect(attempt).toEqual({ mode: 'proxy', outcome });
    expect(plans[SequenceIndexes.first]?.input.network).toBe(decider);
  });
});

it('rethrows non-proxy errors', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const boom = new Error('boom');
    const failing: CagedRunner = {
      /**
       * Runs the configured value.
       */
      run: async (): Promise<ExecOutcome> => {
        await Promise.resolve();
        throw boom;
      },
    };
    const runner = new RunAttempt(
      noAbort,
      failing,
      deciderFactory,
    );
    await expect(runner.execute(
      ctx,
      base,
      plainAssert,
    )).rejects.toBe(boom);
  });
});

it('falls back to disabled networking on proxy gaps', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const outcome = commandFixtures.outcome();
    const modes: boolean[] = [];
    const gapRunner: CagedRunner = {
      /**
       * Runs the configured value.
       *
       * @param plan The plan input.
       * @returns The resulting value.
       */
      run: async (plan): Promise<ExecOutcome> => {
        await Promise.resolve();
        modes.push(typeof plan.input.network !== 'undefined');
        if (typeof plan.input.network !== 'undefined') {
          throw new ProxyUnsupportedError('proxy gap');
        }
        return outcome;
      },
    };
    const runner = new RunAttempt(
      noAbort,
      gapRunner,
      deciderFactory,
    );
    const fallback = await runner.execute(
      ctx,
      base,
      plainAssert,
    );
    expect(fallback).toMatchObject({ mode: 'disabled', reason: 'proxy gap' });
    expect(modes).toEqual([true, false]);
  });
});
