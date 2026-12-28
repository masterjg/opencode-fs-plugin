import type { FindEntry } from './find-entry.js';
import type { FindOptions } from './find-options.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Renders matched find entries as paths or printf templates. */
export interface FindEntryRendering {
  readonly render: (entry: Ro<FindEntry>, options: Ro<FindOptions>) => Promise<string>;
  readonly renderAll: (
    ctx: Ro<RunContext>,
    entries: readonly Ro<FindEntry>[],
    options: Ro<FindOptions>,
  ) => Promise<string[]>;
}
