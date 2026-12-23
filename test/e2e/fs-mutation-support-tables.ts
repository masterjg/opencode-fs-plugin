import {
  type AnySpec,
  defineToolCases,
  type ToolCase,
} from '../cases.js';
import {
  describe,
  expect,
  it,
} from 'vitest';
import { type MutationContext, setup } from './fs-mutation-support-fixtures.js';
import {
  runSpec,
  type RunSpecOptions,
  type RunSpecResult,
} from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { errorOf } from '../values.js';
import { NO_VALUE } from '../../src/core/absent.js';

/** One rejecting scenario row against the mutation fixture. */
interface RejectRow {
  readonly before?: (context: DeepReadonly<MutationContext>) => void | Promise<void>;
  readonly code?: string;
  readonly contains?: string;
  readonly input: unknown;
  readonly name: string;
  readonly options?: RunSpecOptions;
  readonly spec: AnySpec;
  readonly throws?: string;
  readonly verify: (context: DeepReadonly<MutationContext>) => void | Promise<void>;
}

/**
 * Runs one rejecting row and applies its expectations.
 *
 * @param row - Rejection table row.
 * @returns Resolves after the row's assertions pass.
 */
const runReject = async function runReject(row: DeepReadonly<RejectRow>): Promise<void> {
  const context: MutationContext = await setup();
  if (row.before !== NO_VALUE) {
    await row.before(context);
  }
  const pending: Promise<RunSpecResult<never>> = runSpec(
    row.spec,
    row.input,
    context.sb,
    row.options ?? {},
  );
  if (row.throws === NO_VALUE) {
    const error: unknown = await pending.catch((value: unknown): unknown => value);
    expect(error).toMatchObject({ code: row.code });
    if (row.contains !== NO_VALUE) {
      expect(errorOf(error).message).toContain(row.contains);
    }
  } else {
    await expect(pending).rejects.toThrow(row.throws);
  }
  await row.verify(context);
};

/**
 * Registers one rejecting case per row against the mutation fixture.
 *
 * @param title - Describe title.
 * @param rows - Rejection table.
 */
const defineRejects = function defineRejects(title: string, rows: DeepReadonly<readonly RejectRow[]>): void {
  describe(title, (): void => {
    rows.forEach((row: DeepReadonly<RejectRow>): void => {
      it(row.name, async (): Promise<void> => {
        await runReject(row);
      });
    });
  });
};

/** One table group: either success rows, rejection rows, or both. */
export interface TableGroup {
  readonly cases?: readonly ToolCase[];
  readonly rejects?: readonly RejectRow[];
  readonly title: string;
}

/**
 * Registers table groups, one describe per populated table.
 *
 * @param groups - Table groups.
 */
export const defineTableGroups = function defineTableGroups(groups: DeepReadonly<readonly TableGroup[]>): void {
  for (const group of groups) {
    if (group.cases !== NO_VALUE) {
      defineToolCases(
        group.title,
        setup,
        group.cases,
      );
    }
    if (group.rejects !== NO_VALUE) {
      defineRejects(group.title, group.rejects);
    }
  }
};

/** One scenario: title, name, body, and optional timeout. */
export type MutationScenario = readonly [
  title: string,
  name: string,
  run: (context: DeepReadonly<MutationContext>) => Promise<void>,
  timeout?: number,
];

/**
 * Registers a flat scenario list, grouped by title.
 *
 * @param scenarios - Scenario tuples in display order.
 */
export const describeScenarios = function describeScenarios(scenarios: readonly MutationScenario[]): void {
  for (const title of new Set(scenarios.map(([group]: MutationScenario): string => group))) {
    describe(title, (): void => {
      for (const [
        ,
        name,
        run,
        timeout,
      ] of scenarios.filter(([group]: MutationScenario): boolean => group === title)) {
        it(
          name,
          async (): Promise<void> => {
            await run(await setup());
          },
          timeout,
        );
      }
    });
  }
};
