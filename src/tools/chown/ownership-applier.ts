import type { ChownEntry } from './chown-entry.js';
import type { Ownership } from './ownership.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Applies ownership to a list of chown entries. */
export interface OwnershipApplier {
  readonly apply: (
    ctx: Ro<RunContext>,
    entries: readonly Ro<ChownEntry>[],
    ownership: Ro<Ownership>,
    noDereference: boolean,
  ) => Promise<void>;
}
