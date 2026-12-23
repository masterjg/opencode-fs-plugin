import type * as fs from 'node:fs/promises';
import {
  defineFaultGroups,
  defineScenarioGroups,
  installFaultRuntime,
} from './tool-fault-mapping-support.js';
import { DSL_GROUPS } from './tool-fault-mapping-dsl-groups.js';
import { SCENARIO_GROUPS } from './tool-fault-mapping-scenario-groups.js';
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

defineFaultGroups(DSL_GROUPS);
defineScenarioGroups(SCENARIO_GROUPS);
