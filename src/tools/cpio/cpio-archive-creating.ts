import type { CpioInput } from './cpio-input.js';
import type { IO } from '@/core/contracts/io.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Creates a newc cpio archive from paths or inline/stdin bytes. */
export interface CpioArchiveCreating {
  readonly create: (
    ctx: Ro<RunContext>,
    input: Ro<CpioInput>,
    io: Ro<IO>,
    archive: Ro<ResolvedTarget>,
  ) => Promise<ToolResult>;
}
