import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Executes one validated tool input.
 */
export interface Handler<I> {
  execute: (
    ctx: Ro<RunContext>,
    input: Ro<I>,
    io: Ro<IO>,
  ) => Promise<ToolResult>;
}
