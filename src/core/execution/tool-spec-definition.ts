import type { PipeMode } from '../contracts/pipe-mode.js';
import type { SchemaProvider } from '../contracts/schema-provider.js';
import type { ToolHandler } from '../contracts/tool-handler.js';

/** Construction input for a tool specification. */
export interface ToolSpecDefinition<I> extends SchemaProvider {
  readonly description: string;
  readonly handler: ToolHandler<I>;
  readonly mutates: boolean;
  readonly name: string;
  readonly pipeable: PipeMode;
}
