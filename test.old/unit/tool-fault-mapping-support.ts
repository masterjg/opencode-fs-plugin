import {
  aroundEach,
  describe,
  it,
} from 'vitest';
import {
  baseFaultRuntime,
  unavailableFetch,
  withFaultRuntime,
} from './fault-runtime.js';
import { defineToolCases, type ToolCase } from '../cases.js';
import { type FaultRuntime, faultRuntime } from './fault-proxy.js';
import {
  harness,
  type Row,
  type Scenario,
} from './tool-fault-mapping-harness.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { NO_VALUE } from '../../src/core/absent.js';

/** Builds the per-test runtime with mutable fault, fetch and root state. */
const makeRuntime = (): FaultRuntime => baseFaultRuntime(async () => {
  await Promise.resolve();
  const next: Response | undefined = faultRuntime().fetchResponses.shift();
  if (next === NO_VALUE) {
    return await unavailableFetch();
  }
  return next;
});

/** Registers aroundEach with the fault runtime. */
export const installFaultRuntime = (): void => {
  const body = async (runTest: () => Promise<void>): Promise<void> => await withFaultRuntime({
    runTest,
    runtime: makeRuntime(),
  });
  aroundEach(body);
};

/** Registers one group of tool case rows. */
export const defineFaultGroups = function defineFaultGroups(
  groups: DeepReadonly<readonly (readonly [string, readonly Row[]])[]>,
): void {
  groups.forEach(([title, rows]): void => {
    defineToolCases(
      title,
      async () => await harness.setup(),
      rows.map((row: DeepReadonly<Row>): ToolCase => harness.case(row)),
    );
  });
};

/** Registers one group of named scenarios. */
export const defineScenarioGroups = (
  groups: DeepReadonly<readonly (readonly [string, readonly Scenario[]])[]>,
): void => {
  for (const [title, scenarios] of groups) {
    describe(title, (): void => {
      for (const [name, body] of scenarios) {
        it(name, async (): Promise<void> => {
          await body(await harness.setup());
        });
      }
    });
  }
};
