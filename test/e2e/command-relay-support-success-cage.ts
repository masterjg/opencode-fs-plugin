import {
  type ChildHandle,
  type ChildOutput,
  childOutput,
  closedChildHandle,
} from './command-mock-child.js';
import {
  magic0,
  magic1,
  magic443,
  magic80,
} from '../magic-numbers.js';
import { type MockState, relayState } from './command-relay-support-success-state.js';
import type { DeepReadonly } from '../../src/core/readonly.js';

/** One flow offered to the proxy decider. */
interface DecisionFlow {
  readonly host: string;
  readonly port: number;
  readonly protocol: string;
  readonly run: number;
}

/**
 * Checks whether a value is a proxy decider callback.
 *
 * @param value - Candidate callback.
 * @returns True when the value is callable.
 */
const isDecider = (value: unknown): value is (flow: DecisionFlow) => Promise<boolean> => typeof value === 'function';

/**
 * Builds the canned child handle for the recorded proxy verdict.
 *
 * @returns A handle whose output follows the decision.
 */
const childHandle = (): ChildHandle => {
  const state: MockState = relayState();
  const allowed: boolean = state.decision ?? false;
  return closedChildHandle(
    (): void => {
      state.closed += magic1;
    },
    (): void => {
      Reflect.get(state, 'closed');
    },
    (): ChildOutput => childOutput(allowed ? magic0 : magic1, allowed ? 'allowed' : 'denied'),
  );
};

/** Cage stub that drives the proxy decider callback. */
export class Cage {
  private readonly state: MockState = relayState();

  /**
   * Stores the cage options for the test.
   *
   * @param policy - Policy document handed to the real constructor.
   * @param options - Cage options including the proxy decider.
   */
  public constructor(policy: unknown, options: DeepReadonly<Record<string, unknown>>) {
    Reflect.get({ policy }, 'policy');
    this.state.options = options;
  }

  /**
   * Offers one flow to the decider and returns a canned child result.
   *
   * @param command - Child command line.
   * @param spawnOptions - Spawn options carrying the child environment.
   * @returns A canned child handle.
   */
  public readonly spawn = async (
    command: readonly string[],
    spawnOptions: DeepReadonly<{ env?: Record<string, string> }>,
  ): Promise<ChildHandle> => {
    Reflect.get({ command }, 'command');
    const state: MockState = this.state;
    state.spawnEnv = spawnOptions.env;
    const decide: unknown = state.options?.decide;
    if (!isDecider(decide)) {
      throw new TypeError('proxy decider missing');
    }
    const primary: DecisionFlow = {
      host: 'registry.npmjs.org',
      port: magic443,
      protocol: 'http',
      run: magic1,
    };
    const alternate: DecisionFlow = { ...primary, port: magic80 };
    const allowed: boolean = await decide(primary);
    state.decision = allowed && await decide(alternate);
    return childHandle();
  };
}
