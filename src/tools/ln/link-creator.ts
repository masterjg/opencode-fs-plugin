import type { LnInput } from './ln-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Creates links for one or more sources. */
export interface LinkCreator {
  readonly createAll: (
    ctx: Ro<RunContext>,
    sourcePaths: readonly string[],
    destFull: string,
    joinInto: boolean,
    input: Ro<LnInput>,
  ) => Promise<string[]>;
}
