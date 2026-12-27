import type { LineTextInput } from './line-text-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Opens text-tool input as a decoded line stream. */
export interface TextLineInputReader {
  readonly readLines: (
    ctx: Ro<RunContext>,
    paths: readonly string[],
    stdin?: Ro<AsyncIterable<Buffer>>,
  ) => Promise<LineTextInput>;
}
