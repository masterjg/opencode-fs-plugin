import type { LinkSource } from './link-target.js';
import type { LnInput } from './ln-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Resolves link destinations, source paths, and link source text. */
export interface LinkTargetResolver {
  readonly isDirectory: (full: string) => Promise<boolean>;
  readonly linkPathFor: (
    requested: string,
    destFull: string,
    joinInto: boolean,
  ) => string;
  readonly sourceFor: (
    ctx: Ro<RunContext>,
    requested: string,
    linkFull: string,
    input: Ro<LnInput>,
  ) => Promise<LinkSource>;
}
