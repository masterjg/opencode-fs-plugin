import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  applyFixture,
  chmodAt,
  makeEntries,
  markFuture,
  useDataHome,
} from './misc-fixtures.js';
import {
  arrayOf,
  numberOf,
  recordOf,
  stringOf,
} from '../values.js';
import type { BeforeHook, SetupHook } from '../case-builder.js';
import { fixtureEntriesOf, toolSpecOf } from './misc-option-decode.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { runSpec } from '../helpers.js';
import { runtimeRoots } from '../setup-runtime.js';

type NumericEntry = DeepReadonly<readonly [string, number]>;
type ContextView = DeepReadonly<CaseContext>;

const numericMap = (
  apply: (root: string, entry: NumericEntry) => Promise<void>,
): (
  value: unknown,
  context: DeepReadonly<CaseContext>,
) => Promise<void> => async (
  value: unknown,
  context: DeepReadonly<CaseContext>,
): Promise<void> => {
  const items: Readonly<Record<string, unknown>> = recordOf(value, 'step map');
  await Promise.all(Object.entries(items).map(
    async ([name, amount]: readonly [string, unknown]): Promise<void> => {
      await apply(context.root, [name, numberOf(amount, 'amount')]);
    },
  ));
};

const setTimestamp = async (
  root: string,
  [name, milliseconds]: NumericEntry,
): Promise<void> => await fs.utimes(
  path.join(root, name),
  new Date(milliseconds),
  new Date(milliseconds),
);

const runStep = async function runStep(value: unknown, context: ContextView): Promise<void> {
  const [tool, input] = arrayOf(value, 'run');
  await runSpec(
    toolSpecOf(stringOf(tool, 'tool')),
    recordOf(input, 'input'),
    context.sb,
  );
};

const outsideStep = async (value: unknown, context: ContextView): Promise<void> => {
  const outside: string = `${context.root}-outside`;
  runtimeRoots().push(outside);
  await fs.mkdir(outside);
  await fs.symlink(outside, path.join(context.root, stringOf(value, 'outsideLink')));
};

const STEP_ACTIONS: Readonly<Record<string, (value: unknown, context: DeepReadonly<CaseContext>) => Promise<void>>> = {
  chmod: numericMap(chmodAt),
  dataHome: async (value, context): Promise<void> => {
    if (value === true) {
      useDataHome(context.root);
    }
    await Promise.resolve();
  },
  entries: async (value, context): Promise<void> => await applyFixture(context.root, fixtureEntriesOf(value)),
  future: numericMap(markFuture),
  outsideLink: outsideStep,
  run: runStep,
  utimes: numericMap(setTimestamp),
};

const applyStep = async (raw: unknown, context: DeepReadonly<CaseContext>): Promise<void> => {
  const steps: readonly unknown[] = Array.isArray(raw) ? raw : [raw];
  await eachSequential(steps, async (step: unknown): Promise<void> => {
    const spec: Readonly<Record<string, unknown>> = recordOf(step, 'hook step');
    await eachSequential(
      Object.entries(spec),
      async ([key, value]: readonly [string, unknown]): Promise<void> => {
        const action = STEP_ACTIONS[key];
        if (action === NO_VALUE) {
          throw new TypeError(`invalid step key: ${key}`);
        }
        await action(value, context);
      },
    );
  });
};

export const beforeHookOf = function beforeHookOf(raw: unknown): BeforeHook {
  return async (context: ContextView): Promise<void> => await applyStep(raw, context);
};

export const setupHookOf = (raw: unknown): SetupHook => async (): Promise<CaseContext> => {
  const context: CaseContext = await makeEntries('fs-plugin-test-', {});
  await applyStep(raw, context);
  return context;
};
