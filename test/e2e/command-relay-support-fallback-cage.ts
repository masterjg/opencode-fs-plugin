import { type CageCall, state } from './command-relay-support-fallback-state.js';
import {
  type ChildHandle,
  type ChildOutput,
  childOutput,
  closedChildHandle,
} from './command-mock-child.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { mv } from '../magic-numbers.js';
import { proxyGapError } from './command-mock-gap.js';

/** Mock cage that fails its first construction with a capability gap. */
export class Cage {
  private readonly recorded: typeof state = state;

  /** Records the call and throws a capability gap on the first attempt. */
  public constructor(policy: unknown, options: DeepReadonly<CageCall> = {}) {
    Reflect.get({ policy }, 'policy');
    this.recorded.calls.push(options);
    const first: boolean = this.recorded.calls.length === mv('magic1');
    if (first) {
      throw proxyGapError('capability gaps: net-proxy on linux tier t2: pidfd_getfd refused');
    }
  }

  /** Returns a canned fallback child result. */
  public readonly spawn = async (): Promise<ChildHandle> => {
    this.recorded.spawns += mv('magic1');
    const spawns: number = this.recorded.spawns;
    const handle: ChildHandle = closedChildHandle({
      close: (): void => {
        this.recorded.closed += spawns - spawns + mv('magic1');
      },
      kill: (): void => {
        Reflect.get(this.recorded, 'spawns');
      },
      output: (): ChildOutput => childOutput(mv('magic0'), 'fallback'),
    });
    return await Promise.resolve(handle);
  };
}
