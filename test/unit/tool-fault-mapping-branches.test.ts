import type * as fs from 'node:fs/promises';
import {
  defineFaultGroups,
  defineScenarioGroups,
  installFaultRuntime,
} from './tool-fault-mapping-support.js';
import type { Row, Scenario } from './tool-fault-mapping-harness.js';
import { DSL_ROWS_A } from './tool-fault-mapping-branches-dsl.js';
import { DSL_ROWS_B } from './tool-fault-mapping-branches-dsl-b.js';
import { SCENARIOS_A } from './tool-fault-mapping-branches-scenarios-a.js';
import { SCENARIOS_B } from './tool-fault-mapping-branches-scenarios-b.js';
import { SCENARIOS_C } from './tool-fault-mapping-branches-scenarios-c.js';
import { vi } from 'vitest';

type FsModule = typeof fs;

vi.mock('node:fs/promises', async (importOriginal: <T = unknown>() => Promise<T>): Promise<FsModule> => {
  const { wrapFs } = await import('./fault-proxy.js');
  const actual: FsModule = await importOriginal<FsModule>();
  return wrapFs(actual);
});
installFaultRuntime();

const DSL_GROUPS: readonly (readonly [string, readonly Row[]])[] = [
  ['tool branch coverage', [...DSL_ROWS_A, ...DSL_ROWS_B]],
];
const SCENARIO_LIST: readonly Scenario[] = [
  ...SCENARIOS_A,
  ...SCENARIOS_B,
  ...SCENARIOS_C,
];
const SCENARIO_GROUPS: (readonly [string, readonly Scenario[]])[] = [
  ['tool branch coverage', SCENARIO_LIST],
];

defineFaultGroups(DSL_GROUPS);
defineScenarioGroups(SCENARIO_GROUPS);
