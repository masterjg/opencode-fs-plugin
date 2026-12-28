import type { Ro } from '../support/readonly/ro.js';
import type { Runtime } from './runtime.js';

/** Service backed by one injected filesystem runtime. */
export interface RuntimeCarrier {
  readonly runtime: Ro<Runtime>;
}
