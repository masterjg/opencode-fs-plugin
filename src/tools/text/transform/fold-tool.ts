import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as FoldHandler } from '@/tools/text/transform/fold/handler.js';
import type { Input as FoldInput } from '@/tools/text/transform/fold/input.js';
import { Schema as FoldSchema } from '@/tools/text/transform/fold/schema.js';

/**
 * Tool specification for the `fold` tool.
 */
export class FoldTool extends CatalogTool<FoldInput> {
  public constructor() {
    super(new FoldSchema(), new FoldHandler());
  }
}
