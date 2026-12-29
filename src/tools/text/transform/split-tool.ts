import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { SplitHandler } from '@/tools/text/transform/split/handler.js';
import type { SplitInput } from '@/tools/text/transform/split/input.js';
import { SplitSchema } from '@/tools/text/transform/split/schema.js';

/** Tool specification for the `split` tool. */
export class SplitTool extends CatalogTool<SplitInput> {
  public constructor() {
    super(new SplitSchema(), new SplitHandler());
  }
}
