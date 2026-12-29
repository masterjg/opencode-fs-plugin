import type { PipeMode } from '../pipe-mode.js';
import type { SchemaProvider } from '../schema-provider.js';
import type { Handler as ToolHandler } from './handler.js';

/** Public tool definition registered under the fs namespace. */
export interface Spec<I> extends SchemaProvider {
  readonly description: string;
  readonly mutates: boolean;
  readonly name: string;
  readonly pipeable: PipeMode;
  readonly run: ToolHandler<I>['execute'];
}
