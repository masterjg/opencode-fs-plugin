import type { AnyTool } from '@/core/contracts/any-tool.js';
import type { RenderedResult } from '@/core/contracts/rendered-result.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { ExecutionContext as ToolExecutionContext } from '@/core/contracts/tool/execution-context.js';

/**
 * Turns raw host input into a validated, executed, and rendered tool call.
 */
export interface Invoker {
  invoke: (
    tool: Ro<AnyTool>,
    input: unknown,
    context: Ro<ToolExecutionContext>,
  ) => Promise<RenderedResult>;
}
