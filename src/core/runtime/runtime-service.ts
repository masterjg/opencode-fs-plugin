import type { Ro } from '../support/readonly/ro.js';
import type { Runtime } from './runtime.js';
import type { RuntimeCarrier } from './runtime-carrier.js';

/** Base class for services that carry one injected runtime. */
export abstract class RuntimeService implements RuntimeCarrier {
  public readonly runtime: Ro<Runtime>;

  /** Stores the shared runtime for subclass services. */
  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
  }
}
