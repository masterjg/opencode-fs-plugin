import type { ApprovedPath } from '@/tools/system/command/approval/approved-path.js';
import { Approvals as NetworkApprovals } from '@/tools/system/command/network/approvals.js';
import type { Gate as PermissionGate } from '@/core/permissions/gate/gate.js';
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
  rejectGate,
};
