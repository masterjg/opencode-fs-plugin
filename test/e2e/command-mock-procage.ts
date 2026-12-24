import {
  CapabilityGapError as abortGapError,
  POLICY_MOCK as abortPolicy,
} from './command-abort-support-gap-policy.js';
import {
  CapabilityGapError as fallbackGapError,
  POLICY_MOCK as fallbackPolicy,
} from './command-relay-support-fallback-gap-policy.js';
import {
  CapabilityGapError as successGapError,
  POLICY_MOCK as successPolicy,
} from './command-relay-support-success-gap-policy.js';
import {
  CapabilityGapError as violationGapError,
  POLICY_MOCK as violationPolicy,
} from './command-relay-support-violation-gap-policy.js';
import { Cage as abortCage } from './command-abort-support-cage.js';
import { Cage as fallbackCage } from './command-relay-support-fallback-cage.js';
import { Cage as successCage } from './command-relay-support-success-cage.js';
import { Cage as violationCage } from './command-relay-support-violation-cage.js';
import { withProperty } from '../values.js';

type MockKind = 'abort' | 'fallback' | 'success' | 'violation';
type MockTriple = readonly [
  cage: unknown,
  gapError: unknown,
  policy: unknown,
];

const mockOf = function mockOf(kind: MockKind): MockTriple {
  switch (kind) {
    case 'abort': return [
      abortCage,
      abortGapError,
      abortPolicy,
    ];
    case 'fallback': {
      return [
        fallbackCage,
        fallbackGapError,
        fallbackPolicy,
      ];
    }
    case 'success': return [
      successCage,
      successGapError,
      successPolicy,
    ];
    default: return [
      violationCage,
      violationGapError,
      violationPolicy,
    ];
  }
};

/** Builds the procage module mock for one scenario family. */
const procageMock = function procageMock(kind: MockKind): Record<string, unknown> {
  const [
    cage,
    gapError,
    policy,
  ] = mockOf(kind);
  return {
    ...{ ...withProperty('Cage', cage), ...withProperty('CapabilityGapError', gapError) },
    ...{ ...withProperty('Policy', policy) },
  };
};

/** Loads the procage mock for one scenario family asynchronously. */
export const loadProcageMock = async (
  kind: MockKind,
): Promise<Record<string, unknown>> => {
  const mock: Record<string, unknown> = procageMock(kind);
  return await Promise.resolve(mock);
};
