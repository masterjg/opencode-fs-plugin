import type { Outcome as GateOutcome } from '@support/permissions/gate/outcome.js';
import { externalSupport as permissionGateExternalSupport } from '@support/permissions/gate/external-support.js';
import { fixtures as permissionGateFixtures } from '@support/permissions/gate/fixtures.js';
import { internalSupport as permissionGateInternalSupport } from '@support/permissions/gate/internal-support.js';

/**
 * Runs the all.
 *
 * @returns The resulting value.
 */
const runAll = async (): Promise<readonly GateOutcome[]> => [
  ...await permissionGateInternalSupport.runCases(),
  ...await permissionGateExternalSupport.runCases(),
];

/**
 * Shared permission gate scenarios and rule-reader cases.
 */
export const support = {
  context: permissionGateFixtures.context,
  expectedRules: permissionGateFixtures.expectedRules,
  readRules: permissionGateInternalSupport.readRules,
  runAll,
};
