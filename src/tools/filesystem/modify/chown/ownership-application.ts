import type { Entry as ChownEntry } from '@/tools/filesystem/modify/chown/entry.js';
import type { Ownership } from '@/tools/filesystem/modify/chown/ownership.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/**
 * Request describing one ownership application batch.
 */
export interface OwnershipApplication {
  readonly ctx: Ro<RunContext>;
  readonly entries: readonly Ro<ChownEntry>[];
  readonly noDereference: boolean;
  readonly ownership: Ro<Ownership>;
}
