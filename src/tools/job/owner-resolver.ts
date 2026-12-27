import type { Ro } from '@/core/support/readonly/ro.js';

/** Resolves the session owner used to scope job operations. */
export interface OwnerResolver {
  readonly resolve: (context: Ro<object>) => string;
}
