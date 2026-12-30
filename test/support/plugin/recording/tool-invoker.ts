import type { AnyTool } from '@/core/contracts/any-tool.js';
import type { Invoker as BaseToolInvoker } from '@/core/contracts/tool/invoker.js';
import type { RenderedResult } from '@/core/contracts/rendered-result.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { ExecutionContext as ToolExecutionContext } from '@/core/contracts/tool/execution-context.js';

interface InvocationRecord {
  readonly context: Ro<ToolExecutionContext>;
  readonly input: unknown;
  readonly tool: Ro<AnyTool>;
}

/**
 * Tool invoker double recording calls and returning a fixed result.
 */
export class ToolInvoker implements BaseToolInvoker {
  public readonly invocations: InvocationRecord[] = [];

  public result: RenderedResult = { content: '', metadata: {} };

  /**
   * Handles the invoke operation.
   *
   * @param tool The tool input.
   * @param input The input argument.
   * @param context The context input.
   * @returns The resulting value.
   */
  public async invoke(
    tool: Ro<AnyTool>,
    input: unknown,
    context: Ro<ToolExecutionContext>,
  ): Promise<RenderedResult> {
    this.invocations.push({
      context,
      input,
      tool,
    });
    return await Promise.resolve(this.result);
  }
}
