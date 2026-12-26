import {
  type ChildHandle,
  type ChildOutput,
  childOutput,
  closedChildHandle,
} from './command-mock-child.js';
import { type MockState, relayState } from './command-relay-support-success-state.js';
import {
  NUMBER_80,
  ONE,
  ZERO,
} from '../../src/core/numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { NUMBER_443 } from '../numbers.js';

/** One flow offered to the proxy decider. */
interface DecisionFlow {
  readonly host: string;
  readonly port: number;
  readonly protocol: string;
  readonly run: number;
}

/** Checks whether a value is a proxy decider callback. */
const isDecider = (value: unknown): value is (flow: DecisionFlow) => Promise<boolean> => typeof value === 'function';

const requireDecider = (value: unknown): (flow: DecisionFlow) => Promise<boolean> => {
  if (!isDecider(value)) {
    throw new TypeError('proxy decider missing');
  }
  const decider: (flow: DecisionFlow) => Promise<boolean> = value;
  return decider;
};

/** Builds the canned child handle for the recorded proxy verdict. */
const childHandle = function childHandle(): ChildHandle {
  const state: MockState = relayState();
  const allowed: boolean = state.decision ?? false;
  return closedChildHandle({
    close: (): void => {
      state.closed += ONE;
    },
    kill: (): void => {
      Reflect.get(state, 'closed');
    },
    output: (): ChildOutput => childOutput(allowed ? ZERO : ONE, allowed ? 'allowed' : 'denied'),
  });
};

/** Cage stub that drives the proxy decider callback. */
export class Cage {
  private readonly state = relayState();

  /** Stores the cage options for the test. */
  public constructor(policy: unknown, options: DeepReadonly<Record<string, unknown>>) {
    Reflect.get({ policy }, 'policy');
    this.state.options = options;
  }

  /** Offers one flow to the decider and returns a canned child result. */
  public readonly spawn = async (
    command: readonly string[],
    spawnOptions: DeepReadonly<{ env?: Record<string, string> }>,
  ): Promise<ChildHandle> => {
    Reflect.get({ command }, 'command');
    const state: MockState = this.state;
    state.spawnEnv = spawnOptions.env;
    const decide = requireDecider(state.options?.decide);
    const primary: DecisionFlow = {
      ...{ host: 'registry.npmjs.org', port: NUMBER_443 },
      ...{ protocol: 'http', run: ONE },
    };
    const alternate: DecisionFlow = { ...primary, port: NUMBER_80 };
    const allowed: boolean = await decide(primary);
    state.decision = allowed && await decide(alternate);
    return childHandle();
  };
}
