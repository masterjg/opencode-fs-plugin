import type { Entry as ChownEntry } from './entry.js';
import type { Ownership } from './ownership.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Request describing one ownership application batch. */
export interface OwnershipApplication {
  readonly ctx: Ro<RunContext>;
  readonly entries: readonly Ro<ChownEntry>[];
  readonly noDereference: boolean;
  readonly ownership: Ro<Ownership>;
}
