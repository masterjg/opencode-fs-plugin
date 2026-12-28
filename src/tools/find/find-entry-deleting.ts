import type { FindInput } from './find-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Deletes one resolved find entry. */
export interface FindEntryDeleting {
  readonly delete: (
    ctx: Ro<RunContext>,
    input: Ro<FindInput>,
    requested: string,
  ) => Promise<string>;
}
