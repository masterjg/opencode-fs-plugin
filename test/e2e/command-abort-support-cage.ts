import {
  abortRuntime,
  type AbortRuntime,
  type AbortState,
} from './command-abort-support-state.js';
import {
  type ChildHandle,
  type ChildOutput,
  childOutput,
} from './command-mock-child.js';
import { CapabilityGapError } from './command-abort-support-gap-policy.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { magic1 } from '../magic-numbers.js';

const EMPTY_OUTPUT: ChildOutput = childOutput();

/** Mock cage that aborts or throws at the configured stage. */
export class Cage {
  private readonly runtime: AbortRuntime;

  /**
   * Records construction and applies setup failure flags.
   *
   * @param policy - Ignored handle.
   * @param options - Cage options.
   */
  public constructor(policy: unknown, options: DeepReadonly<Record<string, unknown>> = {}) {
    Reflect.get({ policy }, 'policy');
    this.runtime = abortRuntime();
    const state = this.runtime.abortState;
    state.cages += magic1;
    if (state.startAborts) {
      state.controller?.abort();
    }
    if (state.startThrows && typeof options.decide === 'function') {
      throw new CapabilityGapError('capability gaps: net-proxy unsupported', [
        { construct: 'net-proxy', kind: 'unsupported' },
      ]);
    }
  }

  /**
   * Applies the configured spawn behavior and exposes canned child hooks.
   *
   * @returns Child handle used by the command tool.
   */
  public readonly spawn = async (): Promise<ChildHandle> => {
    await Promise.resolve();
    const state = this.runtime.abortState;
    state.spawns += magic1;
    if (state.spawnAborts) {
      state.controller?.abort();
    }
    if (state.spawnThrows) {
      throw new Error('spawn failed');
    }
    return this.childHandle();
  };

  /**
   * Builds the canned child handle for the abort state.
   *
   * @returns The child handle.
   */
  private childHandle(): ChildHandle {
    const state: AbortState = this.runtime.abortState;
    return {
      close: (): void => {
        state.closed += magic1;
      },
      kill: (): void => {
        state.kills += magic1;
      },
      output: async (): Promise<ChildOutput> => await this.outputOf(),
      violations: async (): Promise<never[]> => {
        await Promise.resolve();
        return [];
      },
    };
  }

  /**
   * Produces the canned child output for the abort state.
   *
   * @returns The child output.
   */
  private async outputOf(): Promise<ChildOutput> {
    const state: AbortState = this.runtime.abortState;
    await Promise.resolve();
    if (state.outputAborts) {
      state.controller?.abort();
    }
    if (state.outputThrows) {
      throw new Error('output failed');
    }
    return EMPTY_OUTPUT;
  }
}
