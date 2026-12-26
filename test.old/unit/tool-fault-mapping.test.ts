import type * as fs from 'node:fs/promises';
import {
  defineFaultGroups,
  defineScenarioGroups,
  installFaultRuntime,
} from './tool-fault-mapping-support.js';
import { DSL_GROUPS } from './tool-fault-mapping-dsl-groups.js';
import { DSL_ROWS_A } from './tool-fault-mapping-branches-dsl.js';
import { DSL_ROWS_B } from './tool-fault-mapping-branches-dsl-b.js';
import { EXTRA_SCENARIOS_A } from './tool-fault-mapping-branches-extra-cases-a.js';
import { EXTRA_SCENARIOS_B } from './tool-fault-mapping-branches-extra-cases-b.js';
import type { Scenario } from './tool-fault-mapping-harness.js';
import { SCENARIO_GROUPS } from './tool-fault-mapping-scenario-groups.js';
import { SCENARIOS_A } from './tool-fault-mapping-branches-scenarios-a.js';
import { SCENARIOS_B } from './tool-fault-mapping-branches-scenarios-b.js';
import { SCENARIOS_C } from './tool-fault-mapping-branches-scenarios-c.js';
import { DSL_GROUPS as SZ_DSL_GROUPS } from './tool-fault-mapping-sz-dsl.js';
import { SZ_SCENARIOS_A } from './tool-fault-mapping-sz-scenarios-a.js';
import { SZ_SCENARIOS_B } from './tool-fault-mapping-sz-scenarios-b.js';
import { SZ_SCENARIOS_C } from './tool-fault-mapping-sz-scenarios-c.js';
import { vi } from 'vitest';

type FsModule = typeof fs;

vi.mock(
  'node:fs/promises',
  async (importOriginal: <T = unknown>() => Promise<T>): Promise<FsModule> => {
    const mock = await import('./fault-mock.js');
    return await mock.wrapFsMock(importOriginal);
  },
);
installFaultRuntime();

defineFaultGroups([
  ...DSL_GROUPS,
  ['tool branch coverage', [...DSL_ROWS_A, ...DSL_ROWS_B]],
  ...SZ_DSL_GROUPS,
]);
const ALL_BRANCH: readonly Scenario[] = [
  ...SCENARIOS_A,
  ...SCENARIOS_B,
  ...SCENARIOS_C,
  ...EXTRA_SCENARIOS_A,
  ...EXTRA_SCENARIOS_B,
];
defineScenarioGroups([
  ...SCENARIO_GROUPS,
  ['tool branch coverage', ALL_BRANCH],
  ['s-z tool fault coverage', [
    ...SZ_SCENARIOS_A,
    ...SZ_SCENARIOS_B,
    ...SZ_SCENARIOS_C,
  ]],
]);
