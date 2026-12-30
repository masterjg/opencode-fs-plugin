import { executionSupport } from '@support/execution/execution-support.js';
import type { InvokerFixture } from '@support/execution/invoker-fixture.js';
import type { RenderedResult } from '@/core/contracts/rendered-result.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { ExecutionContext as ToolExecutionContext } from '@/core/contracts/tool/execution-context.js';

interface InvocationOptions {
  readonly input: unknown;
  readonly sessionID?: string;
  readonly tool?: 'outsideTool' | 'tool';
}

/**
 * Handles the invoke fixture operation.
 *
 * @param run The run input.
 * @param options The options input.
 */
const invokeFixture = async (
  run: (fixture: Ro<InvokerFixture>, result: Ro<RenderedResult>) => Promise<void> | void,
  options: Ro<InvocationOptions>,
): Promise<void> => {
  await executionSupport.withInvokerFixture(async (fixture, context): Promise<void> => {
    const effective: Ro<ToolExecutionContext> = typeof options.sessionID === 'undefined'
      ? context
      : { ...context, sessionID: options.sessionID };
    const target = typeof options.tool === 'undefined' ? fixture.tool : fixture[options.tool];
    const result: RenderedResult = await fixture.invoker.invoke(
      target,
      options.input,
      effective,
    );
    await run(fixture, result);
  });
};

/**
 * Shared invocation helpers for tool execution tests.
 */
export const invocationSupport = {
  invokeFixture,
};
