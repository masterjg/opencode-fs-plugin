import { arrayOf, isRecord } from '../values.js';
import {
  type MockPolicy,
  type PolicyRule,
  relayState,
} from './command-relay-support-success-state.js';
import { mockPolicyDocument, type MockPolicyDocument } from './command-mock-policy.js';
import { namedKey165 } from '../named-keys.js';

export { CapabilityGapError } from './command-mock-gap.js';

/** Preset policy document shape returned by the mocked procage API. */
type PresetPolicy = MockPolicyDocument;

/** Checks whether a value is one policy filesystem rule. */
const isPolicyRule = function isPolicyRule(value: unknown): value is PolicyRule {
  const rule: unknown = value;
  return isRecord(rule)
    && typeof rule.access === 'string'
    && isRecord(rule.target)
    && typeof rule.target.subpath === 'string';
};

/** Checks whether a value is a list of valid policy rules. */
const hasValidRules = (value: unknown): boolean => Array.isArray(value)
  && arrayOf(value, 'policy.fs').every((rule: unknown): boolean => isPolicyRule(rule));

/** Checks whether a value is a valid mock policy document. */
const isMockPolicy = function isMockPolicy(value: unknown): value is MockPolicy {
  const record: unknown = value;
  if (!isRecord(record)) {
    return false;
  }
  const ipc: unknown = record.ipc;
  return hasValidRules(record.fs)
    && isRecord(ipc)
    && Array.isArray(ipc[namedKey165])
    && typeof record.net === 'string';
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
    toJSON: (): PresetPolicy => mockPolicyDocument(),
  }),
};
