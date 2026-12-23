import type * as fs from 'node:fs/promises';
import { defineScenarioGroups, installFaultRuntime } from './tool-fault-mapping-support.js';
import { EXTRA_SCENARIOS_A } from './tool-fault-mapping-branches-extra-cases-a.js';
import { EXTRA_SCENARIOS_B } from './tool-fault-mapping-branches-extra-cases-b.js';
import type { Scenario } from './tool-fault-mapping-harness.js';
import { vi } from 'vitest';

type FsModule = typeof fs;

vi.mock('node:fs/promises', async (importOriginal: <T = unknown>() => Promise<T>): Promise<FsModule> => {
  const { wrapFs } = await import('./fault-proxy.js');
  const actual: FsModule = await importOriginal<FsModule>();
  return wrapFs(actual);
});

installFaultRuntime();

const SCENARIO_LIST: readonly Scenario[] = [
  ...EXTRA_SCENARIOS_A,
  ...EXTRA_SCENARIOS_B,
];
const SCENARIO_GROUPS: readonly (readonly [string, readonly Scenario[]])[] = [
  ['tool branch coverage', SCENARIO_LIST],
];

defineScenarioGroups(SCENARIO_GROUPS);
