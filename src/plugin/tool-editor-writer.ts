import type { RenderedResult } from '../core/contracts/rendered-result.js';
import type { Ro } from '../core/support/readonly/ro.js';
import type { ToolExecutionContext } from '../core/contracts/tool-execution-context.js';
import type { TSchema } from '@sinclair/typebox';

/** Host editor surface used to register tools and their namespace. */
export interface ToolEditorWriter {
  readonly add: (tool: Ro<{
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
  }>) => void;
  readonly namespace: (namespace: {
    readonly description: string;
    readonly name: string;
  }) => void;
}
