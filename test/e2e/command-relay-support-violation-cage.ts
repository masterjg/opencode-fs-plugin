import {
  type ChildCounter,
  type ChildHandle,
  type ChildOutput,
  childOutput,
  counterChildHandle,
} from './command-mock-child.js';
import {
  type MockState,
  type ViolationLike,
  violationState,
} from './command-relay-support-violation-state.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { mv } from '../magic-numbers.js';
import { proxyGapError } from './command-mock-gap.js';

/** Checks whether the first cage construction must report a capability gap. */
const gapOnFirstAttempt = function gapOnFirstAttempt(
  current: DeepReadonly<MockState>,
  options: DeepReadonly<Record<string, unknown>>,
): boolean {
  return current.calls.length === mv('magic1') && (current.gapOnFirst ?? false) && typeof options.decide === 'function';
};

/** Cage mock that applies the configured construction failure mode. */
export class Cage {
  private readonly recorded: MockState = violationState();

  /** Records the options and optionally fails or aborts during construction. */
  public constructor(policy: unknown, options?: DeepReadonly<Record<string, unknown>>) {
    Reflect.get({ policy }, 'policy');
    const current: MockState = this.recorded;
    const chosen: DeepReadonly<Record<string, unknown>> = options ?? {};
    current.calls.push(chosen);
    if (gapOnFirstAttempt(current, chosen)) {
      throw proxyGapError();
    }
    if (current.rejectCage ?? false) {
      throw new Error('bad policy');
    }
    current.abortInCage?.abort();
  }

  /** Yields a child handle whose hooks reflect the configured state. */
  public readonly spawn = async (): Promise<ChildHandle<ViolationLike>> => {
    await Promise.resolve();
    const current: MockState = this.recorded;
    current.spawns += mv('magic1');
    const handle = (field: ChildCounter): void => {
      const counter: 'closed' | 'kill' = field === 'closed' ? 'closed' : 'kill';
      current[counter] += mv('magic1');
    };
    return counterChildHandle(
      handle,
      (): ChildOutput => childOutput(),
      async (): Promise<ViolationLike[]> => {
        await Promise.resolve();
        return current.violations;
      },
    );
  };
}
