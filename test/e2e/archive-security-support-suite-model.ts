import type { DeepReadonly } from '../../src/core/readonly.js';
import type { Fixture } from './archive-security-support-model.js';
import type { GatedRun } from '../gated.js';

/** Mutable runtime state shared by the steps of one archive case. */
export interface SuiteState {
  controller?: AbortController;
  result?: GatedRun;
}

/** Read-only fixture view used by suite handlers. */
export type SuiteFixture = DeepReadonly<Fixture>;

/** Positional arguments passed to one step handler. */
export type Args = DeepReadonly<readonly unknown[]>;

/** One step handler invoked by the suite interpreter. */
export type Handler = (fixture: SuiteFixture, args: Args) => Promise<void> | void;

/** One encoded archive test case. */
export type SuiteCase = Readonly<{
  group: string;
  name: string;
  steps: readonly Args[];
  timeout?: number;
}>;

const STATES: WeakMap<SuiteFixture, SuiteState> = new WeakMap();

/** Returns the mutable state for one fixture. */
export const stateOf = (fixture: SuiteFixture): SuiteState => {
  const existing: SuiteState | undefined = STATES.get(fixture);
  if (typeof existing === 'undefined') {
    const created: SuiteState = {};
    STATES.set(fixture, created);
    return created;
  }
  return existing;
};
