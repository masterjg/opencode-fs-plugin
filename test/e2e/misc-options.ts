import {
  arrayOf,
  recordOf,
  stringOf,
} from '../values.js';
import { beforeHookOf, setupHookOf } from './misc-option-steps.js';
import {
  buildFixtureTables,
  buildToolCases,
  defineCases,
  defineCaseSuite,
  type HookSets,
  type SetupHook,
} from '../case-builder.js';
import { register, type Table } from './misc-tables.js';
import { checkOf } from './misc-checks.js';
import { describe } from 'vitest';
import { emptySetup } from './misc-fixtures.js';
import { NO_VALUE } from '../../src/core/absent.js';

const descriptorOf = function descriptorOf(descriptor: unknown): Readonly<Record<string, unknown>> {
  return recordOf(descriptor, 'hook descriptor');
};

const hookSetsFrom = function hookSetsFrom(spec: Readonly<Record<string, unknown>>): HookSets {
  return {
    before: 'before' in spec ? arrayOf(spec.before, 'before').map(beforeHookOf) : NO_VALUE,
    check: 'check' in spec ? arrayOf(spec.check, 'check').map(checkOf) : NO_VALUE,
    setup: 'setup' in spec ? arrayOf(spec.setup, 'setup').map(setupHookOf) : NO_VALUE,
    values: 'values' in spec ? arrayOf(spec.values, 'values') : NO_VALUE,
  };
};

const hooksFrom = (descriptor: unknown): HookSets => hookSetsFrom(descriptorOf(descriptor));

const setupOf = (hooks: HookSets): SetupHook => {
  const hooksSetup: readonly SetupHook[] | undefined = hooks.setup;
  if (hooksSetup === NO_VALUE) {
    return emptySetup;
  }
  const [first] = hooksSetup;
  return first ?? emptySetup;
};

const suiteContextOf = (hooks: HookSets): Readonly<Record<string, unknown>> => ({
  before: hooks.before,
  check: hooks.check,
  setup: setupOf(hooks),
  values: hooks.values,
});

const optionRunner = (
  run: (data: unknown, hooks: HookSets) => void,
): (data: unknown, descriptor: unknown) => void => (
  data: unknown,
  descriptor: unknown,
): void => {
  run(data, hooksFrom(descriptor));
};

export const optionTables = function optionTables(data: unknown, descriptor: unknown): readonly Table[] {
  return buildFixtureTables(data, hooksFrom(descriptor));
};

export const registerOptionTables = optionRunner((data: unknown, hooks: HookSets): void => {
  describe('text option coverage', (): void => {
    register(buildFixtureTables(data, hooks));
  });
});

export const defineDecodedSuite = optionRunner((data: unknown, hooks: HookSets): void => {
  Reflect.apply(
    defineCaseSuite,
    NO_VALUE,
    [data, suiteContextOf(hooks)],
  );
});

export const defineDecodedCases = (data: unknown, descriptor: unknown): void => {
  const spec: Readonly<Record<string, unknown>> = descriptorOf(descriptor);
  const hooks: HookSets = hookSetsFrom(spec);
  defineCases({
    cases: buildToolCases(data, hooks),
    setup: setupOf(hooks),
    title: stringOf(spec.title, 'title'),
  });
};
