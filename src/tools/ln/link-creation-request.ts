import type { LnInput } from './ln-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Request describing one link creation batch. */
export interface LinkCreationRequest {
  readonly ctx: Ro<RunContext>;
  readonly destFull: string;
  readonly input: Ro<LnInput>;
  readonly joinInto: boolean;
  readonly sourcePaths: readonly string[];
}
