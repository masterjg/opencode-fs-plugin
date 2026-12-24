import {
  abortRuntime,
  type AbortRuntime,
  type AbortState,
} from './command-abort-support-state.js';
import {
  type ChildHandle,
  type ChildOutput,
  childOutput,
  counterChildHandle,
} from './command-mock-child.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { mv } from '../magic-numbers.js';
import { proxyGapError } from './command-mock-gap.js';

const EMPTY_OUTPUT: ChildOutput = childOutput();

const abortOn = function abortOn(state: DeepReadonly<AbortState>, flag: boolean): void {
  if (flag) {
    state.controller?.abort();
  }
};

/** Mock cage that aborts or throws at the configured stage. */
export class Cage {
  private readonly runtime: AbortRuntime;

  /** Records construction and applies setup failure flags. */
  public constructor(policy: unknown, options: DeepReadonly<Record<string, unknown>> = {}) {
    Reflect.get({ policy }, 'policy');
    this.runtime = abortRuntime();
    const state = this.begin('cages', 'startAborts');
    if (state.startThrows && typeof options.decide === 'function') {
      throw proxyGapError();
    }
  }

  /** Applies the configured spawn behavior and exposes canned child hooks. */
  public readonly spawn = async (): Promise<ChildHandle> => {
    await Promise.resolve();
    const state = this.begin('spawns', 'spawnAborts');
    if (state.spawnThrows) {
      throw new Error('spawn failed');
    }
    return this.childHandle();
  };

  private begin(counter: 'cages' | 'spawns', flag: 'startAborts' | 'spawnAborts'): AbortState {
    const state: AbortState = this.runtime.abortState;
    state[counter] += mv('magic1');
    abortOn(state, state[flag]);
    return state;
  }

  /** Builds the canned child handle for the abort state. */
  private childHandle(): ChildHandle {
    const state: AbortState = this.runtime.abortState;
    return counterChildHandle(
      (field): void => {
        if (field === 'closed') {
          state.closed += mv('magic1');
        } else {
          state.kills += mv('magic1');
        }
      },
      async (): Promise<ChildOutput> => await this.outputOf(),
    );
  }

  /** Produces the canned child output for the abort state. */
  private async outputOf(): Promise<ChildOutput> {
    const state: AbortState = this.runtime.abortState;
    await Promise.resolve();
    abortOn(state, state.outputAborts);
    if (state.outputThrows) {
      throw new Error('output failed');
    }
    return EMPTY_OUTPUT;
  }
}
