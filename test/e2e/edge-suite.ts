import {
  decodeJsonCases,
  type HookSets,
  type SetupHook,
} from '../json-cases.js';
import { decodeBase64Json } from '../encoded-data.js';
import { defineToolCases } from '../cases.js';
import { isRecord } from '../values.js';

/** Hooks and setup for a decoded compact JSON suite. */
export type SuiteArgs = Omit<HookSets, 'setup'> & { readonly setup: SetupHook };

/** Registers one compact base64 JSON suite with hooks and setup. */
export const defineJsonSuite = function defineJsonSuite(
  text: string,
  context: SuiteArgs,
): void {
  const raw: unknown = decodeBase64Json(text);
  if (!isRecord(raw) || typeof raw.title !== 'string' || !Array.isArray(raw.cases)) {
    throw new TypeError('JSON suite needs title and cases');
  }
  const cases: string = Buffer.from(JSON.stringify(raw.cases), 'utf8').toString('base64');
  const { setup: hookSetup, ...hooks } = context;
  defineToolCases(
    raw.title,
    hookSetup,
    decodeJsonCases(cases, hooks),
  );
};
