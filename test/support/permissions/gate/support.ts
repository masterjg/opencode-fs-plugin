import type { GateOutcome } from './outcome.js';
import { permissionGateExternalSupport } from './external-support.js';
import { permissionGateFixtures } from './fixtures.js';
import { permissionGateInternalSupport } from './internal-support.js';

const runAll = async (): Promise<readonly GateOutcome[]> => [
  ...await permissionGateInternalSupport.runCases(),
  ...await permissionGateExternalSupport.runCases(),
];

/** Shared permission gate scenarios and rule-reader cases. */
export const permissionGateSupport = {
  context: permissionGateFixtures.context,
  expectedRules: permissionGateFixtures.expectedRules,
  readRules: permissionGateInternalSupport.readRules,
  runAll,
};
