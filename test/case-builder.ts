import {
  type AnySpec,
  type CaseExpectation,
  defineToolCases,
  type ToolCase,
} from './cases.js';
import {
  type BeforeHook,
  type CheckHook,
  type HookSets,
  resolveFixtureValue,
  type SetupHook,
} from './fixture-values.js';
import {
  ONE,
  TWO,
  ZERO,
} from '../src/core/numbers.js';
import type { DeepReadonly } from '../src/core/readonly.js';
import { isRecord } from './values.js';
import { TOOLS } from '../src/tool-registry.js';

export type {
  BeforeHook,
  CheckHook,
  HookSets,
  SetupHook,
};

/** One built hook table tuple. */
export type HookTable = readonly [
  string,
  SetupHook,
  readonly ToolCase[],
];

/** Structured setup context for one declarative fixture suite. */
export type SuiteContext = Omit<HookSets, 'setup'> & { readonly setup: SetupHook };

const isCaseExpectation = function isCaseExpectation(value: unknown): value is CaseExpectation {
  return isRecord(value);
};
const isSetupHook = function isSetupHook(value: unknown): value is SetupHook {
  return typeof value === 'function';
};

const specFor = (name: string): AnySpec => {
  for (const spec of TOOLS) {
    if (spec.name === name) {
      return spec;
    }
  }
  throw new Error(`missing test tool: ${name}`);
};

const buildExpectation = function buildExpectation(
  raw: unknown,
  hooks: HookSets,
): CaseExpectation | string {
  if (typeof raw === 'string') {
    return raw;
  }
  const expectation: unknown = resolveFixtureValue(raw ?? {}, hooks);
  if (typeof expectation === 'object' && isCaseExpectation(expectation)) {
    return expectation;
  }
  throw new TypeError('invalid fixture expectation');
};

const buildCase = (raw: unknown, hooks: HookSets): ToolCase => {
  if (!isRecord(raw) || typeof raw.name !== 'string' || typeof raw.tool !== 'string') {
    throw new TypeError('invalid fixture tool case');
  }
  const expectation: CaseExpectation | string = buildExpectation(raw.expect, hooks);
  return {
    input: resolveFixtureValue(raw.input, hooks),
    name: raw.name,
    spec: specFor(raw.tool),
    ...typeof expectation === 'string' ? { error: expectation } : expectation,
  };
};

const buildCasesFromData = (raw: unknown, hooks: HookSets): ToolCase[] => {
  if (!Array.isArray(raw)) {
    throw new TypeError('fixture case list must be an array');
  }
  return raw.map((item: unknown): ToolCase => buildCase(item, hooks));
};

/** Builds tool cases from declarative fixture data with optional hooks. */
export const buildToolCases = (data: unknown, hooks: HookSets = {}): ToolCase[] => buildCasesFromData(data, hooks);

const buildTable = function buildTable(item: unknown, hooks: HookSets): HookTable {
  if (!Array.isArray(item)) {
    throw new TypeError('fixture table must be a tuple');
  }
  const title: unknown = item.at(ZERO);
  const setup: unknown = resolveFixtureValue(item.at(ONE), hooks);
  const cases: unknown = item.at(TWO);
  if (typeof title !== 'string' || !isSetupHook(setup)) {
    throw new TypeError('invalid fixture table header');
  }
  return [
    title,
    setup,
    buildCasesFromData(cases, hooks),
  ];
};

/** Builds hook tables from declarative fixture data. */
export const buildFixtureTables = function buildFixtureTables(
  data: unknown,
  hooks: HookSets = {},
): readonly HookTable[] {
  if (!Array.isArray(data)) {
    throw new TypeError('fixture table list must be an array');
  }
  return data.map((item: unknown): HookTable => buildTable(item, hooks));
};

/** Context accepted by defineCases. */
type CasesContext = DeepReadonly<{
  readonly cases: readonly ToolCase[];
  readonly setup: SetupHook;
  readonly title: string;
}>;

/** Registers one built tool case list with a title and setup. */
export const defineCases = function defineCases(context: CasesContext): void {
  defineToolCases(
    context.title,
    context.setup,
    context.cases,
  );
};

/** Registers one declarative fixture suite with its setup context. */
export const defineCaseSuite = function defineCaseSuite(
  data: unknown,
  context: SetupHook | SuiteContext,
): void {
  if (!isRecord(data)) {
    throw new TypeError('fixture suite needs title and cases');
  }
  const title: unknown = data.title;
  const cases: unknown = data.cases;
  if (typeof title !== 'string' || !Array.isArray(cases)) {
    throw new TypeError('fixture suite needs title and cases');
  }
  const hooks: HookSets = typeof context === 'function'
    ? {}
    : { ...{ before: context.before, check: context.check }, ...{ values: context.values } };
  const setup: SetupHook = typeof context === 'function' ? context : context.setup;
  defineToolCases(
    title,
    setup,
    buildCasesFromData(cases, hooks),
  );
};
