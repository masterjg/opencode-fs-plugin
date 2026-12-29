import type { AnyTool } from '../any-tool.js';
import type { RenderedResult } from '../rendered-result.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { ExecutionContext as ToolExecutionContext } from './execution-context.js';

/** Turns raw host input into a validated, executed, and rendered tool call. */
export interface Invoker {
  invoke: (
    tool: Ro<AnyTool>,
    input: unknown,
    context: Ro<ToolExecutionContext>,
  ) => Promise<RenderedResult>;
}
