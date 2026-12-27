import type { Buf } from '@/core/support/readonly/buf.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TarInput } from './tar-input.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Extracts a tar archive buffer into its destination directory. */
export interface TarArchiveExtracting {
  readonly extract: (
    ctx: Ro<RunContext>,
    input: Ro<TarInput>,
    buffer: Buf,
  ) => Promise<ToolResult>;
}
