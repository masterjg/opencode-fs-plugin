import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ZipInput } from './zip-input.js';

/** Creates ZIP archives from paths or inline/stdin stream input. */
export interface ZipArchiveCreating {
  readonly create: (
    ctx: Ro<RunContext>,
    input: Ro<ZipInput>,
    io: Ro<IO>,
  ) => Promise<ToolResult>;
}
