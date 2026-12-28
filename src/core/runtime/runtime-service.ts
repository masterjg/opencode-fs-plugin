import type { Ro } from '../support/readonly/ro.js';
import type { Runtime } from './runtime.js';

/** Base class for services that carry one injected runtime. */
export abstract class RuntimeService {
  public readonly runtime: Ro<Runtime>;

  /** Stores the shared runtime for subclass services. */
  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
  }
}
