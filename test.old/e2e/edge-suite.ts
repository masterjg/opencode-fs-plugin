import {
  buildToolCases,
  type HookSets,
  type SetupHook,
} from '../case-builder.js';
import { defineToolCases } from '../cases.js';
import { isRecord } from '../values.js';

/** Hooks and setup for a declarative fixture suite. */
export type SuiteArgs = Omit<HookSets, 'setup'> & { readonly setup: SetupHook };

/** Registers one declarative fixture suite with hooks and setup. */
export const defineFixtureSuite = function defineFixtureSuite(
  data: unknown,
  context: SuiteArgs,
): void {
  if (!isRecord(data) || typeof data.title !== 'string' || !Array.isArray(data.cases)) {
    throw new TypeError('fixture suite needs title and cases');
  }
  const { setup: hookSetup, ...hooks } = context;
  defineToolCases(
    data.title,
    hookSetup,
    buildToolCases(data.cases, hooks),
  );
};
