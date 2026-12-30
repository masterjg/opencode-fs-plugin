import type { Ro } from '@/core/readonly/ro.js';
import type { RootContext } from '@/plugin/root-context.js';

/**
 * Resolves the project sandbox root from host setup location data.
 */
export interface SandboxRootResolver {
  readonly resolve: (context: Ro<RootContext>) => string;
}
