import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { FindHandler } from '@/tools/search/find/handler.js';
import type { FindInput } from '@/tools/search/find/input.js';
import { FindSchema } from '@/tools/search/find/schema.js';

/** Tool specification for the `find` tool. */
export class FindTool extends CatalogTool<FindInput> {
  /** Creates the find tool from its schema and handler. */
  public constructor() {
    super(new FindSchema(), new FindHandler());
  }
}
