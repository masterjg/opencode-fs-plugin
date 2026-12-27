import type { CollectedTextInput } from './collected-text-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Reads and buffers all bytes from resolved text-tool input. */
export interface TextInputCollector {
  readonly read: (
    ctx: Ro<RunContext>,
    paths: readonly string[],
    stdin?: Ro<AsyncIterable<Buffer>>,
  ) => Promise<CollectedTextInput>;
}
