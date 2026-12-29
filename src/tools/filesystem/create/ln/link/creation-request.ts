import type { Input as LnInput } from '../input.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Request describing one link creation batch. */
export interface CreationRequest {
  readonly ctx: Ro<RunContext>;
  readonly destFull: string;
  readonly input: Ro<LnInput>;
  readonly joinInto: boolean;
  readonly sourcePaths: readonly string[];
}
