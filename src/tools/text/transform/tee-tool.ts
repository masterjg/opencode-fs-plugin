import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as TeeHandler } from '@/tools/text/transform/tee/handler.js';
import type { Input as TeeInput } from '@/tools/text/transform/tee/input.js';
import { Schema as TeeSchema } from '@/tools/text/transform/tee/schema.js';

/**
 * Tool specification for the `tee` tool.
 */
export class TeeTool extends CatalogTool<TeeInput> {
  public constructor() {
    super(new TeeSchema(), new TeeHandler());
  }
}
