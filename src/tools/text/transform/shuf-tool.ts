import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as ShufHandler } from '@/tools/text/transform/shuf/handler.js';
import type { Input as ShufInput } from '@/tools/text/transform/shuf/input.js';
import { Schema as ShufSchema } from '@/tools/text/transform/shuf/schema.js';

/**
 * Tool specification for the `shuf` tool.
 */
export class ShufTool extends CatalogTool<ShufInput> {
  public constructor() {
    super(new ShufSchema(), new ShufHandler());
  }
}
