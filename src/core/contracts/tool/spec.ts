import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';

/**
 * Public tool definition registered under the fs namespace.
 */
export interface Spec<I> extends SchemaProvider {
  readonly description: string;
  readonly mutates: boolean;
  readonly name: string;
  readonly pipeable: PipeMode;
  readonly run: ToolHandler<I>['execute'];
}
