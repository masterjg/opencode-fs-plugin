import type { Ro } from '../core/support/readonly/ro.js';
import type { RootContext } from './root-context.js';

/** Resolves the project sandbox root from host setup location data. */
export interface SandboxRootResolver {
  readonly resolve: (context: Ro<RootContext>) => string;
}
