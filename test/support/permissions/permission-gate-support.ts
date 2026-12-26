import type { GateOutcome } from './gate-outcome.js';
import { permissionGateExternalSupport } from './permission-gate-external-support.js';
import { permissionGateFixtures } from './permission-gate-fixtures.js';
import { permissionGateInternalSupport } from './permission-gate-internal-support.js';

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
