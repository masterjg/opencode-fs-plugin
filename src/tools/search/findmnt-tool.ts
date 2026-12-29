import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { FindmntHandler } from '@/tools/search/findmnt/handler.js';
import type { FindmntInput } from '@/tools/search/findmnt/input.js';
import { FindmntSchema } from '@/tools/search/findmnt/schema.js';

/** Tool specification for the `findmnt` tool. */
export class FindmntTool extends CatalogTool<FindmntInput> {
  public constructor() {
    super(new FindmntSchema(), new FindmntHandler());
  }
}
