import type { RenderedResult } from '../../core/contracts/rendered-result.js';
import type { Ro } from '../../core/support/readonly/ro.js';
import type { ExecutionContext as ToolExecutionContext } from '../../core/contracts/tool/execution-context.js';
import type { TSchema } from '@sinclair/typebox';

/** Tool definition handed to the host tool editor. */
export interface ToolDefinition {
  readonly description: string;
  readonly execute: (
    input: unknown,
    context: Ro<ToolExecutionContext>,
  ) => Promise<RenderedResult>;
  readonly input: TSchema;
  readonly name: string;
  readonly options: {
    readonly namespace: string;
    readonly permission: string;
  };
}
