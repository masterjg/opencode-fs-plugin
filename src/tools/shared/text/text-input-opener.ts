import type { OpenedTextInput } from './opened-text-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Opens tool input paths or stdin as a byte stream after target resolution. */
export interface TextInputOpener {
  readonly open: (
    ctx: Ro<RunContext>,
    paths: readonly string[],
    stdin?: Ro<AsyncIterable<Buffer>>,
  ) => Promise<OpenedTextInput>;
}
