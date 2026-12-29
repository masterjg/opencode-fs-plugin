import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { ShufHandler } from '@/tools/text/transform/shuf/handler.js';
import type { ShufInput } from '@/tools/text/transform/shuf/input.js';
import { ShufSchema } from '@/tools/text/transform/shuf/schema.js';

/** Tool specification for the `shuf` tool. */
export class ShufTool extends CatalogTool<ShufInput> {
  public constructor() {
    super(new ShufSchema(), new ShufHandler());
  }
}
