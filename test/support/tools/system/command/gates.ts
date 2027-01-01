import type { ApprovedPath } from '@/tools/system/command/approval/approved-path.js';
import { expect } from 'vitest';
import { Approvals as NetworkApprovals } from '@/tools/system/command/network/approvals.js';
import type { Gate as PermissionGate } from '@/core/permissions/gate/gate.js';
import type { Rule as PermissionRule } from '@/core/permissions/rule/rule.js';
import type { Ro } from '@/core/readonly/ro.js';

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

/**
 * Shared command tool permission gate fixtures.
 */
export const gates = {
  approvals,
  askRejectGate,
  neverResolvingGate,
  rejectGate,
  rejectTrustedGate,
};
