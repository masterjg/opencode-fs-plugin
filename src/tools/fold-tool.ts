import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { FoldHandler } from '@/tools/fold/fold-handler.js';
import type { FoldInput } from '@/tools/fold/fold-input.js';
import { FoldSchema } from '@/tools/fold/fold-schema.js';

/** Tool specification for the `fold` tool. */
export class FoldTool extends CatalogTool<FoldInput> {
  public constructor() {
    super(new FoldSchema(), new FoldHandler());
  }
}
