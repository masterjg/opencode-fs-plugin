import type { ApprovedPath } from '@/tools/system/command/approval/approved-path.js';
import type { Executor as AttemptExecutor } from '@/tools/system/command/attempt/executor.js';
import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import { expect } from 'vitest';
import { Approvals as NetworkApprovals } from '@/tools/system/command/network/approvals.js';
import type { Attempt as NetworkAttempt } from '@/tools/system/command/network/attempt.js';
import type { Gate as PermissionGate } from '@/core/permissions/gate/gate.js';
import type { Rule as PermissionRule } from '@/core/permissions/rule/rule.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { UnapprovedPathFinder } from '@/tools/system/command/approval/unapproved-path-finder.js';

/**
 * Builds a permission gate with a custom external assertion.
 *
 * @param assertExternal The assert external input.
 * @returns The resulting value.
 */
const gate = function gate(assertExternal: PermissionGate['assertExternal']): PermissionGate {
  return {
    /**
     * Asserts the configured value.
     */
    assert: async (): Promise<void> => await Promise.resolve(),
    assertExternal,

    /**
     * Asserts the trusted.
     */
    assertTrusted: async (): Promise<void> => await Promise.resolve(),

    /**
     * Handles the rules operation.
     *
     * @returns The resulting value.
     */
    rules: async (): Promise<[]> => await Promise.resolve([]),
  };
};

const allowGate: PermissionGate = gate(async (): Promise<void> => await Promise.resolve());

const rejectGate: PermissionGate = gate(async (): Promise<void> => {
  await Promise.resolve();
  throw new Error('denied');
});

const rejectTrustedGate: PermissionGate = {
  /**
   * Asserts the configured value.
   */
  assert: async (): Promise<void> => await Promise.resolve(),

  /**
   * Asserts the external.
   */
  assertExternal: async (): Promise<void> => await Promise.resolve(),

  /**
   * Asserts the trusted.
   */
  assertTrusted: async (): Promise<void> => {
    await Promise.resolve();
    throw new Error('denied');
  },

  /**
   * Handles the rules operation.
   *
   * @returns The resulting value.
   */
  rules: async (): Promise<[]> => await Promise.resolve([]),
};

const askRejectGate: PermissionGate = {
  ...rejectTrustedGate,

  /**
   * Handles the rules operation.
   *
   * @returns The resulting value.
   */
  rules: async (): Promise<PermissionRule[]> => await Promise.resolve([
    {
      action: 'fs_command_network',
      effect: 'ask',
      resource: '*',
    },
  ]),
};

const neverResolvingGate: PermissionGate = gate(
  async (): Promise<never> => await new Promise<never>(
    (resolve: (value: never) => void): void => {
      expect(resolve).toBeDefined();
    },
  ),
);

/**
 * Handles the approvals operation.
 *
 * @param entries The entries input.
 * @returns The resulting value.
 */
const approvals = (entries: Ro<readonly ApprovedPath[]> = []): NetworkApprovals => new NetworkApprovals(
  allowGate,
  entries,
);

const FIRST_DENIED_CALL = 1;

const CALL_INCREMENT = 1;

type CagedBase = Ro<Omit<CagedInput, 'network'>>;

interface CapturedExecutor {
  bases: CagedBase[];
  executor: AttemptExecutor;
}

/**
 * Builds an executor capturing each retry input it receives.
 *
 * @param attempt The attempt input.
 * @returns The resulting capture.
 */
const capturingExecutor = function capturingExecutor(
  attempt: Ro<NetworkAttempt>,
): CapturedExecutor {
  const bases: CagedBase[] = [];
  return {
    bases,
    executor: {
      /**
       * Captures the retry input and returns the completed attempt.
       *
       * @param runCtx The ctx input.
       * @param runBase The base input.
       * @returns The resulting value.
       */
      execute: async (runCtx, runBase): Promise<NetworkAttempt> => {
        await Promise.resolve();
        expect(runCtx).toBeDefined();
        bases.push(runBase);
        return attempt;
      },
    },
  };
};

/**
 * Builds a finder reporting one denied path before reporting none.
 *
 * @returns The resulting finder.
 */
const deniedOnceFinder = function deniedOnceFinder(): UnapprovedPathFinder {
  let calls = 0;
  return {
    /**
     * Finds the configured value.
     *
     * @returns The resulting value.
     */
    find: (): string[] => {
      calls += CALL_INCREMENT;
      return calls === FIRST_DENIED_CALL ? ['/denied'] : [];
    },
  };
};

/**
 * Shared command tool permission gate fixtures.
 */
export const gates = {
  approvals,
  askRejectGate,
  capturingExecutor,
  deniedOnceFinder,
  neverResolvingGate,
  rejectGate,
  rejectTrustedGate,
};
