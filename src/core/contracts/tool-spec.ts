import type { PipeMode } from './pipe-mode.js';
import type { SchemaProvider } from './schema-provider.js';
import type { ToolHandler } from './tool-handler.js';

/** Public tool definition registered under the fs namespace. */
export interface ToolSpec<I> extends SchemaProvider {
  readonly description: string;
  readonly mutates: boolean;
  readonly name: string;
  readonly pipeable: PipeMode;
  readonly run: ToolHandler<I>['execute'];
}
