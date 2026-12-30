import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as SplitHandler } from '@/tools/text/transform/split/handler.js';
import type { Input as SplitInput } from '@/tools/text/transform/split/input.js';
import { Schema as SplitSchema } from '@/tools/text/transform/split/schema.js';

/**
 * Tool specification for the `split` tool.
 */
export class SplitTool extends CatalogTool<SplitInput> {
  public constructor() {
    super(new SplitSchema(), new SplitHandler());
  }
}
