import type * as fs from 'node:fs/promises';
import {
  defineFaultGroups,
  defineScenarioGroups,
  installFaultRuntime,
} from './tool-fault-mapping-support.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { DSL_GROUPS } from './tool-fault-mapping-sz-dsl.js';
import type { Scenario } from './tool-fault-mapping-harness.js';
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

const SCENARIO_LIST: readonly Scenario[] = [
  ...SZ_SCENARIOS_A,
  ...SZ_SCENARIOS_B,
  ...SZ_SCENARIOS_C,
];
const SCENARIO_GROUPS: DeepReadonly<readonly (readonly [string, readonly Scenario[]])[]> = [
  [
    's-z tool fault coverage',
    SCENARIO_LIST,
  ],
];

defineFaultGroups(DSL_GROUPS);
defineScenarioGroups(SCENARIO_GROUPS);
