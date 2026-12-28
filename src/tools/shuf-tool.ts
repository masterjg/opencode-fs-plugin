import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { ShufHandler } from '@/tools/shuf/shuf-handler.js';
import type { ShufInput } from '@/tools/shuf/shuf-input.js';
import { ShufSchema } from '@/tools/shuf/shuf-schema.js';

/** Tool specification for the `shuf` tool. */
export class ShufTool extends CatalogTool<ShufInput> {
  public constructor() {
    super(new ShufSchema(), new ShufHandler());
  }
}
