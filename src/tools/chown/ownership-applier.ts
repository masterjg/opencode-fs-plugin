import type { OwnershipApplication } from './ownership-application.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Applies ownership to a list of chown entries. */
export interface OwnershipApplier {
  readonly apply: (request: Ro<OwnershipApplication>) => Promise<void>;
}
