import type { ChownEntry } from './chown-entry.js';
import type { Ownership } from './ownership.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Changes ownership of one filesystem entry. */
export interface OwnerChanger {
  readonly change: (
    entry: Ro<ChownEntry>,
    ownership: Ro<Ownership>,
    noDereference: boolean,
  ) => Promise<void>;
}
