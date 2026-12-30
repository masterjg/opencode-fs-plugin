import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as PipeHandler } from '@/tools/system/pipe/handler.js';
import type { Input as PipeInput } from '@/tools/system/pipe/input.js';
import { Schema as PipeSchema } from '@/tools/system/pipe/schema.js';

/**
 * Tool specification for the `pipe` tool.
 */
export class PipeTool extends CatalogTool<PipeInput> {
  public constructor() {
    super(new PipeSchema(), new PipeHandler());
  }
}
