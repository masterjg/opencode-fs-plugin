import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { NlHandler } from '@/tools/nl/nl-handler.js';
import type { NlInput } from '@/tools/nl/nl-input.js';
import { NlSchema } from '@/tools/nl/nl-schema.js';

/** Tool specification for the `nl` tool. */
export class NlTool extends CatalogTool<NlInput> {
  public constructor() {
    super(new NlSchema(), new NlHandler());
  }
}
