import { namedKey165 } from '../named-keys.js';

/** Minimal preset policy document returned by the mocked procage API. */
export interface MockPolicyDocument {
  readonly fs: never[];
  readonly ipc: { readonly [namedKey165]: never[] };
  readonly net: string;
}

/** Builds a mock policy document with no rules. */
export const mockPolicyDocument = (): MockPolicyDocument => ({
  fs: [],
  ipc: { [namedKey165]: [] },
  net: 'none',
});

/** Shared mock policy document with no rules. */
export const MOCK_POLICY_DOCUMENT: MockPolicyDocument = mockPolicyDocument();
