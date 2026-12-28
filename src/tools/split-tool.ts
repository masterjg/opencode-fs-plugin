import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { SplitHandler } from '@/tools/split/split-handler.js';
import type { SplitInput } from '@/tools/split/split-input.js';
import { SplitSchema } from '@/tools/split/split-schema.js';

/** Tool specification for the `split` tool. */
export class SplitTool extends CatalogTool<SplitInput> {
  public constructor() {
    super(new SplitSchema(), new SplitHandler());
  }
}
