import {
  type ChildHandle,
  type ChildOutput,
  childOutput,
} from './command-mock-child.js';
import {
  type MockState,
  type ViolationLike,
  violationState,
} from './command-relay-support-violation-state.js';
import { CapabilityGapError } from './command-relay-support-violation-gap-policy.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { magic1 } from '../magic-numbers.js';

/**
 * Checks whether the first cage construction must report a capability gap.
 *
 * @param current - Current mock state.
 * @returns True when the first attempt has the gap flag set.
 */
const gapOnFirstAttempt = function gapOnFirstAttempt(
  current: DeepReadonly<MockState>,
  options: DeepReadonly<Record<string, unknown>>,
): boolean {
  return current.calls.length === magic1 && (current.gapOnFirst ?? false) && typeof options.decide === 'function';
};

/** Cage mock that applies the configured construction failure mode. */
export class Cage {
  private readonly recorded: MockState = violationState();

  /**
   * Records the options and optionally fails or aborts during construction.
   *
   * @param policy - Ignored policy document.
   * @param options - Cage options passed by the tool.
   */
  public constructor(policy: unknown, options?: DeepReadonly<Record<string, unknown>>) {
    Reflect.get({ policy }, 'policy');
    const current: MockState = this.recorded;
    const chosen: DeepReadonly<Record<string, unknown>> = options ?? {};
    current.calls.push(chosen);
    if (gapOnFirstAttempt(current, chosen)) {
      throw new CapabilityGapError('capability gaps: net-proxy unsupported', [
        { construct: 'net-proxy', kind: 'unsupported' },
      ]);
    }
    if (current.rejectCage ?? false) {
      throw new Error('bad policy');
    }
    current.abortInCage?.abort();
  }

  /**
   * Yields a child handle whose hooks reflect the configured state.
   *
   * @returns The mocked child handle.
   */
  public readonly spawn = async (): Promise<ChildHandle<ViolationLike>> => {
    await Promise.resolve();
    const current: MockState = this.recorded;
    current.spawns += magic1;
    return {
      close: (): void => {
        current.closed += magic1;
      },
      kill: (): void => {
        current.kill += magic1;
      },
      output: async (): Promise<ChildOutput> => {
        await Promise.resolve();
        return childOutput();
      },
      violations: async (): Promise<ViolationLike[]> => {
        await Promise.resolve();
        return current.violations;
      },
    };
  };
}
