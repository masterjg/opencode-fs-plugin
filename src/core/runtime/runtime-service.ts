import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

/**
 * Base class for services that carry one injected runtime.
 */
export abstract class RuntimeService {
  public readonly runtime: Ro<Runtime>;

  /**
   * Stores the shared runtime for subclass services.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
  }
}
