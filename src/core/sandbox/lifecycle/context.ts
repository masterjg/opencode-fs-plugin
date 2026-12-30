import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Roots as SandboxRoots } from '@/core/sandbox/workspace/roots.js';

/**
 * Sandbox root metadata plus injected runtime and error-normalizer services.
 */
export interface Context extends SandboxRoots {
  readonly errors: Ro<ErrorNormalizer>;
  readonly runtime: Ro<Runtime>;
}
