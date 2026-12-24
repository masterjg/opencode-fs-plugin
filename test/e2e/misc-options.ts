import {
  arrayOf,
  recordOf,
  stringOf,
} from '../values.js';
import {
  beforeHookOf,
  setupHookOf,
} from './misc-option-steps.js';
import {
  decodeJsonCases,
  decodeJsonTables,
  defineCases,
  defineSuite,
  type HookSets,
  type SetupHook,
} from '../json-cases.js';
import {
  register,
  type Table,
} from './misc-tables.js';
import { checkOf } from './misc-checks.js';
import { describe } from 'vitest';
import { emptySetup } from './misc-fixtures.js';
import { NO_VALUE } from '../../src/core/absent.js';

const descriptorOf = function descriptorOf(descriptor: string): Readonly<Record<string, unknown>> {
  const parsed: unknown = JSON.parse(descriptor);
  return recordOf(parsed, 'hook descriptor');
};

const hookSetsFrom = function hookSetsFrom(spec: Readonly<Record<string, unknown>>): HookSets {
  return {
    before: 'before' in spec ? arrayOf(spec.before, 'before').map(beforeHookOf) : NO_VALUE,
    check: 'check' in spec ? arrayOf(spec.check, 'check').map(checkOf) : NO_VALUE,
    setup: 'setup' in spec ? arrayOf(spec.setup, 'setup').map(setupHookOf) : NO_VALUE,
    values: 'values' in spec ? arrayOf(spec.values, 'values') : NO_VALUE,
  };
};

const hooksFrom = (descriptor: string): HookSets => hookSetsFrom(descriptorOf(descriptor));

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
  run: (text: string, hooks: HookSets) => void,
): (text: string, descriptor: string) => void => (text: string, descriptor: string): void => {
  run(text, hooksFrom(descriptor));
};

export const optionTables = function optionTables(text: string, descriptor: string): readonly Table[] {
  return decodeJsonTables(text, hooksFrom(descriptor));
};

export const registerOptionTables = optionRunner((text: string, hooks: HookSets): void => {
  describe('text option coverage', (): void => {
    register(decodeJsonTables(text, hooks));
  });
});

export const defineDecodedSuite = optionRunner((text: string, hooks: HookSets): void => {
  Reflect.apply(
    defineSuite,
    NO_VALUE,
    [text, suiteContextOf(hooks)],
  );
});

export const defineDecodedCases = (text: string, descriptor: string): void => {
  const spec: Readonly<Record<string, unknown>> = descriptorOf(descriptor);
  const hooks: HookSets = hookSetsFrom(spec);
  defineCases({
    cases: decodeJsonCases(text, hooks),
    setup: setupOf(hooks),
    title: stringOf(spec.title, 'title'),
  });
};
