import { CatalogTool } from '@/core/schema/catalog-tool.js';
import { FindHandler } from '@/tools/find/find-handler.js';
import type { FindInput } from '@/tools/find/find-input.js';
import { FindSchema } from '@/tools/find/find-schema.js';

/** Tool specification for the `find` tool. */
export class FindTool extends CatalogTool<FindInput> {
  /** Creates the find tool from its schema and handler. */
  public constructor() {
    super(new FindSchema(), new FindHandler());
  }
}
