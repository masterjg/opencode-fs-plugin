import { contextFixture } from '@support/tools/system/command/context-fixture.js';
import { DiscoverExternalPaths } from '@/tools/system/command/approval/discover-external-paths.js';
import type { ExecOutcome } from '@/tools/system/command/execution/exec-outcome.js';
import type { ExistingBoundaryResolving } from '@/tools/system/command/surface/existing-boundary-resolving.js';
import { expect } from 'vitest';
import { Approvals as NetworkApprovals } from '@/tools/system/command/network/approvals.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Rule as PermissionRule } from '@/core/permissions/rule/rule.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { UnapprovedPaths } from '@/tools/system/command/approval/unapproved-paths.js';

const APPROVAL_REQUEST_COUNT = 2;

/**
 * Finds the unapproved.
 *
 * @param ctx The ctx input.
 * @param network The network input.
 * @param outcome The outcome input.
 * @returns The resulting value.
 */
const findUnapproved = (
  ctx: Ro<RunContext>,
  network: Ro<NetworkApprovals>,
  outcome: Ro<ExecOutcome>,
): string[] => new UnapprovedPaths(new DiscoverExternalPaths()).find(
  ctx,
  network,
  outcome,
);

/**
 * Handles the target of operation.
 *
 * @param full The full input.
 * @param requested The requested input.
 * @returns The resulting value.
 */
const targetOf = (full: string, requested: string): ResolvedTarget => ({
  full,
  outside: false,
  realAncestor: full,
  requested,
});

/**
 * Handles the boundary stub operation.
 *
 * @param dir The dir input.
 * @param file The file input.
 * @param absent The absent input.
 * @returns The resulting value.
 */
const boundaryStub = (
  dir: string,
  file: string,
  absent: string,
): ExistingBoundaryResolving => ({
  /**
   * Resolves the configured value.
   *
   * @param ctx The ctx input.
   * @param candidate The candidate input.
   * @returns The resulting value.
   */
  resolve: async (ctx, candidate): Promise<ResolvedTarget | undefined> => {
    await Promise.resolve();
    expect(ctx).toBeDefined();
    if (candidate === 'dir') {
      return targetOf(dir, 'dir');
    }
    if (candidate === 'file') {
      return targetOf(file, 'file');
    }
    if (candidate === 'stat-fail') {
      return targetOf(absent, 'stat-fail');
    }
    return NO_VALUE;
  },
});

/**
 * Builds a gate carrying one egress rule.
 *
 * @param action The action input.
 * @param resource The resource input.
 * @param effect The effect input.
 * @returns The resulting gate.
 */
const egressGate = (
  action: string,
  resource: string,
  effect: PermissionRule['effect'],
): ReturnType<typeof contextFixture.gate> => contextFixture.gate([
  {
    action,
    effect,
    resource,
  },
]);

/**
 * Asserts one network host through a ruled gate and records the assertion.
 *
 * @param gate The gate input.
 * @param host The host input.
 */
const assertEgressHost = async (
  gate: Ro<ReturnType<typeof contextFixture.gate>>,
  host: string,
): Promise<void> => {
  await contextFixture.withContext(async (fixture): Promise<void> => {
    const approvals = new NetworkApprovals(fixture.ctx.permissionFor('fs_command_network'));
    await approvals.assert(host);
    expect(approvals.resources).toEqual([host]);
    expect(gate.trusted).toEqual([[host]]);
  }, { permission: gate });
};

/**
 * Shared command approval test fixtures and helpers.
 */
export const approvalFixtures = {
  approvalRequestCount: APPROVAL_REQUEST_COUNT,
  assertEgressHost,
  boundaryStub,
  egressGate,
  findUnapproved,
  targetOf,
};
