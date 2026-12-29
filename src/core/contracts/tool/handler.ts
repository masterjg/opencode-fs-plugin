import type { IO } from '../io.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { RunContext } from '../run-context.js';
import type { Result as ToolResult } from './result.js';

/** Executes one validated tool input. */
export interface Handler<I> {
  execute: (
    ctx: Ro<RunContext>,
    input: Ro<I>,
    io: Ro<IO>,
  ) => Promise<ToolResult>;
}
