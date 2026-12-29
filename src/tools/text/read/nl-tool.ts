import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { NlHandler } from '@/tools/text/read/nl/handler.js';
import type { NlInput } from '@/tools/text/read/nl/input.js';
import { NlSchema } from '@/tools/text/read/nl/schema.js';

/** Tool specification for the `nl` tool. */
export class NlTool extends CatalogTool<NlInput> {
  public constructor() {
    super(new NlSchema(), new NlHandler());
  }
}
