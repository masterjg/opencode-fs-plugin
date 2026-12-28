import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { FindmntHandler } from '@/tools/findmnt/findmnt-handler.js';
import type { FindmntInput } from '@/tools/findmnt/findmnt-input.js';
import { FindmntSchema } from '@/tools/findmnt/findmnt-schema.js';

/** Tool specification for the `findmnt` tool. */
export class FindmntTool extends CatalogTool<FindmntInput> {
  public constructor() {
    super(new FindmntSchema(), new FindmntHandler());
  }
}
