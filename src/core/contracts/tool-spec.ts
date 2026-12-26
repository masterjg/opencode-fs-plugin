import type { IO } from './io.js';
import type { PipeMode } from './pipe-mode.js';
import type { Ro } from '../support/readonly/ro.js';
import type { RunContext } from './run-context.js';
import type { SchemaProvider } from './schema-provider.js';
import type { ToolResult } from './tool-result.js';

/** Public tool definition registered under the fs namespace. */
export interface ToolSpec<I> extends SchemaProvider {
  readonly description: string;
  readonly mutates: boolean;
  readonly name: string;
  readonly pipeable: PipeMode;
  run: (
    ctx: Ro<RunContext>,
    input: Ro<I>,
    io: Ro<IO>,
  ) => Promise<ToolResult>;
}
