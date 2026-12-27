import type { Buf } from '@/core/support/readonly/buf.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Lists tar archive member names as a tool result. */
export interface TarMemberListing {
  readonly list: (
    ctx: Ro<RunContext>,
    archive: string,
    buffer: Buf,
  ) => Promise<ToolResult>;
}
