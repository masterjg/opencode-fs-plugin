import {
  ONE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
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
      expect(calls).toHaveLength(TWO);
      expect(calls[ZERO]).toHaveProperty('decide');
      expect(calls[ONE]).not.toHaveProperty('decide');
    },
  },
];
