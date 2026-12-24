
/** Minimal preset policy document returned by the mocked procage API. */

import { withProperty } from '../values.js';
export interface MockPolicyDocument {
  readonly fs: never[];
  readonly ipc: Readonly<Record<string, readonly never[]>>;
  readonly net: string;
}

/** Builds a mock policy document with no rules. */
export const mockPolicyDocument = (): MockPolicyDocument => ({
  fs: [],
  ipc: { ...withProperty('unix_sockets', []) },
  net: 'none',
});

/** Shared mock policy document with no rules. */
export const MOCK_POLICY_DOCUMENT: MockPolicyDocument = mockPolicyDocument();
