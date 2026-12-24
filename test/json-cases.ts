import {
  type AnySpec,
  type CaseExpectation,
  defineToolCases,
  type ToolCase,
} from './cases.js';
import {
  type BeforeHook,
  type CheckHook,
  decodeJsonValue,
  type HookSets,
  type SetupHook,
} from './json-values.js';
import {
  ONE,
  TWO,
  ZERO,
} from '../src/core/numbers.js';
import { decodeBase64Json } from './encoded-data.js';
import type { DeepReadonly } from '../src/core/readonly.js';
import { isRecord } from './values.js';
import { TOOLS } from '../src/tool-registry.js';
export type {
  BeforeHook,
  CheckHook,
  HookSets,
  SetupHook,
};

/** One decoded hook table tuple. */
export type HookTable = readonly [
  string,
  SetupHook,
  readonly ToolCase[],
];

/** Structured setup context for one compact JSON suite. */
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

const decodeExpectation = function decodeExpectation(
  raw: unknown,
  hooks: HookSets,
): CaseExpectation | string {
  if (typeof raw === 'string') {
    return raw;
  }
  const expectation: unknown = decodeJsonValue(raw ?? {}, hooks);
  if (typeof expectation === 'object' && isCaseExpectation(expectation)) {
    return expectation;
  }
  throw new TypeError('invalid JSON expectation');
};

const decodeCase = (raw: unknown, hooks: HookSets): ToolCase => {
  if (!isRecord(raw) || typeof raw.name !== 'string' || typeof raw.tool !== 'string') {
    throw new TypeError('invalid JSON tool case');
  }
  const expectation: CaseExpectation | string = decodeExpectation(raw.expect, hooks);
  return {
    input: decodeJsonValue(raw.input, hooks),
    name: raw.name,
    spec: specFor(raw.tool),
    ...typeof expectation === 'string' ? { error: expectation } : expectation,
  };
};

const parseList = (text: string, message: string): unknown[] => {
  const raw: unknown = decodeBase64Json(text);
  if (Array.isArray(raw)) {
    return raw;
  }
  throw new TypeError(message);
};

const decodeRawCases = (raw: unknown, hooks: HookSets): ToolCase[] => {
  if (!Array.isArray(raw)) {
    throw new TypeError('JSON case list must be an array');
  }
  return raw.map((item: unknown): ToolCase => decodeCase(item, hooks));
};

/** Decodes compact JSON tool cases with optional hook arrays. */
export const decodeJsonCases = (text: string, hooks: HookSets = {}): ToolCase[] => {
  const raw: unknown[] = parseList(text, 'JSON case list must be an array');
  return decodeRawCases(raw, hooks);
};

const decodeTable = function decodeTable(item: unknown, hooks: HookSets): HookTable {
  if (!Array.isArray(item)) {
    throw new TypeError('JSON table must be a tuple');
  }
  const title: unknown = item.at(ZERO);
  const setup: unknown = decodeJsonValue(item.at(ONE), hooks);
  const cases: unknown = item.at(TWO);
  if (typeof title !== 'string' || !isSetupHook(setup)) {
    throw new TypeError('invalid JSON table header');
  }
  return [
    title,
    setup,
    decodeRawCases(cases, hooks),
  ];
};

/** Decodes compact JSON hook tables with their setup callbacks. */
export const decodeJsonTables = function decodeJsonTables(
  text: string,
  hooks: HookSets = {},
): readonly HookTable[] {
  const rows: unknown[] = parseList(text, 'JSON table list must be an array');
  const tables: HookTable[] = [];
  for (const item of rows) {
    tables.push(decodeTable(item, hooks));
  }
  return tables;
};

/** Context accepted by defineCases. */
type CasesContext = DeepReadonly<{
  readonly cases: readonly ToolCase[];
  readonly setup: SetupHook;
  readonly title: string;
}>;

/** Registers one decoded tool case list with a title and setup. */
export const defineCases = function defineCases(context: CasesContext): void {
  defineToolCases(
    context.title,
    context.setup,
    context.cases,
  );
};

/** Registers one compact JSON tool suite with its setup context. */
export const defineSuite = function defineSuite(
  text: string,
  context: SetupHook | SuiteContext,
): void {
  const raw: unknown = decodeBase64Json(text);
  if (!isRecord(raw)) {
    throw new TypeError('JSON suite needs title and cases');
  }
  const title: unknown = raw.title;
  const cases: unknown = raw.cases;
  if (typeof title !== 'string' || !Array.isArray(cases)) {
    throw new TypeError('JSON suite needs title and cases');
  }
  const hooks: HookSets = typeof context === 'function'
    ? {}
    : { ...{ before: context.before, check: context.check }, ...{ values: context.values } };
  const setup: SetupHook = typeof context === 'function' ? context : context.setup;
  defineToolCases(
    title,
    setup,
    decodeRawCases(cases, hooks),
  );
};
