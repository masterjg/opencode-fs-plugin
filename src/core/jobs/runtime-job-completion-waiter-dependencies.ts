import type { Ro } from '../support/readonly/ro.js';
import type { Runtime } from '../runtime/runtime.js';

/** Collaborators required by the runtime job completion waiter. */
export interface RuntimeJobCompletionWaiterDependencies {
  readonly runtime: Ro<Runtime>;
}
