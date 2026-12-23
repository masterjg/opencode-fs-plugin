import { arrayOf, isRecord } from '../values.js';
import {
  type MockPolicy,
  type PolicyRule,
  relayState,
} from './command-relay-support-success-state.js';
import { namedKey165 } from '../named-keys.js';

export { CapabilityGapError } from './command-mock-gap.js';

/** Preset policy document shape returned by the mocked procage API. */
interface PresetPolicy {
  fs: never[];
  ipc: { [namedKey165]: never[] };
  net: string;
}

/**
 * Checks whether a value is one policy filesystem rule.
 *
 * @param value - Value to inspect.
 * @returns True when the value has a string access and target subpath.
 */
const isPolicyRule = function isPolicyRule(value: unknown): value is PolicyRule {
  if (!isRecord(value)) {
    return false;
  }
  const { access, target } = value;
  return typeof access === 'string' && isRecord(target) && typeof target.subpath === 'string';
};

/**
 * Checks whether a value is a list of valid policy rules.
 *
 * @param value - Value to inspect.
 * @returns True when the value is an array of policy rules.
 */
const hasValidRules = function hasValidRules(value: unknown): boolean {
  if (!Array.isArray(value)) {
    return false;
  }
  const rules: unknown[] = arrayOf(value, 'policy.fs');
  return rules.every((rule: unknown): boolean => isPolicyRule(rule));
};

/**
 * Checks whether a value is a valid mock policy document.
 *
 * @param value - Value to inspect.
 * @returns True when the value has valid rules, ipc sockets, and net mode.
 */
const isMockPolicy = function isMockPolicy(value: unknown): value is MockPolicy {
  if (!isRecord(value)) {
    return false;
  }
  const ipc: unknown = value.ipc;
  return hasValidRules(value.fs) && isRecord(ipc) && Array.isArray(ipc[namedKey165]) && typeof value.net === 'string';
};

/** Policy stub that records the document the command tool builds. */
export const POLICY_MOCK = {
  fromJSON: (document: unknown): Record<string, unknown> => {
    if (!isMockPolicy(document)) {
      throw new TypeError('invalid policy document');
    }
    relayState().policy = document;
    return {
      withProxy: (hosts: readonly string[]): Record<string, never> => {
        relayState().proxyHosts = hosts;
        return {};
      },
    };
  },
  preset: (): { toJSON: () => PresetPolicy } => ({
    toJSON: (): PresetPolicy => ({
      fs: [],
      ipc: { [namedKey165]: [] },
      net: 'none',
    }),
  }),
};
