import { CapabilityGapError as abortGapError, POLICY_MOCK as abortPolicy } from './command-abort-support-gap-policy.js';
import {
  CapabilityGapError as fallbackGapError,
  POLICY_MOCK as fallbackPolicy,
} from './command-relay-support-fallback-gap-policy.js';
import {
  namedKey28,
  namedKey29,
  namedKey59,
} from '../named-keys.js';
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

type MockKind = 'abort' | 'fallback' | 'success' | 'violation';

const MOCKS: Readonly<Record<MockKind, readonly [
  unknown,
  unknown,
  unknown,
]>> = {
  abort: [
    abortCage,
    abortGapError,
    abortPolicy,
  ],
  fallback: [
    fallbackCage,
    fallbackGapError,
    fallbackPolicy,
  ],
  success: [
    successCage,
    successGapError,
    successPolicy,
  ],
  violation: [
    violationCage,
    violationGapError,
    violationPolicy,
  ],
};

/**
 * Builds the procage module mock for one scenario family.
 *
 * @param kind - Scenario family.
 * @returns The mocked procage exports.
 */
export const procageMock = function procageMock(kind: MockKind): Record<string, unknown> {
  const [
    cage,
    gapError,
    policy,
  ] = MOCKS[kind];
  return {
    [namedKey28]: cage,
    [namedKey29]: gapError,
    [namedKey59]: policy,
  };
};
