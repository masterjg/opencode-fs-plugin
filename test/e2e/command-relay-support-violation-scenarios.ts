import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import type { RejectionScenario } from './command-relay-support-violation-model.js';
import { violationState } from './command-relay-support-violation-state.js';

/** Policy rejection table rows. */
export const REJECTION_SCENARIOS: readonly RejectionScenario[] = [
  {
    arrange: (): void => {
      violationState().rejectCage = true;
    },
    name: 'surfaces a policy rejection instead of hiding it behind the proxy',
  },
  {
    arrange: (): void => {
      violationState().gapOnFirst = true;
      violationState().rejectCage = true;
    },
    name: 'surfaces a policy rejection on the networking-off fallback too',
    verify: (calls: DeepReadonly<Record<string, unknown>[]>): void => {
      expect(calls).toHaveLength(mv('magic2'));
      expect(calls[mv('magic0')]).toHaveProperty('decide');
      expect(calls[mv('magic1')]).not.toHaveProperty('decide');
    },
  },
];
