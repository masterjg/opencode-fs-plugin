import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as FindHandler } from '@/tools/search/find/handler.js';
import type { Input as FindInput } from '@/tools/search/find/input.js';
import { Schema as FindSchema } from '@/tools/search/find/schema.js';

/**
 * Tool specification for the `find` tool.
 */
export class FindTool extends CatalogTool<FindInput> {
  /**
   * Creates the find tool from its schema and handler.
   */
  public constructor() {
    super(new FindSchema(), new FindHandler());
  }
}
