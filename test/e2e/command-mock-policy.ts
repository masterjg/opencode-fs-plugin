import { namedKey165 } from '../named-keys.js';

/** Minimal preset policy document returned by the mocked procage API. */
export interface MockPolicyDocument {
  fs: never[];
  ipc: { [namedKey165]: never[] };
  net: string;
}

/** Shared mock policy document with no rules. */
export const MOCK_POLICY_DOCUMENT: MockPolicyDocument = {
  fs: [],
  ipc: { [namedKey165]: [] },
  net: 'none',
};
