import type { Outcome as GateOutcome } from './outcome.js';
import { externalSupport as permissionGateExternalSupport } from './external-support.js';
import { fixtures as permissionGateFixtures } from './fixtures.js';
import { internalSupport as permissionGateInternalSupport } from './internal-support.js';

const runAll = async (): Promise<readonly GateOutcome[]> => [
  ...await permissionGateInternalSupport.runCases(),
  ...await permissionGateExternalSupport.runCases(),
];

/** Shared permission gate scenarios and rule-reader cases. */
export const support = {
  context: permissionGateFixtures.context,
  expectedRules: permissionGateFixtures.expectedRules,
  readRules: permissionGateInternalSupport.readRules,
  runAll,
};
