import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as FindmntHandler } from '@/tools/search/findmnt/handler.js';
import type { Input as FindmntInput } from '@/tools/search/findmnt/input.js';
import { Schema as FindmntSchema } from '@/tools/search/findmnt/schema.js';

/**
 * Tool specification for the `findmnt` tool.
 */
export class FindmntTool extends CatalogTool<FindmntInput> {
  public constructor() {
    super(new FindmntSchema(), new FindmntHandler());
  }
}
