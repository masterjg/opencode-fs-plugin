import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { PasteHandler } from '@/tools/paste/paste-handler.js';
import type { PasteInput } from '@/tools/paste/paste-input.js';
import { PasteSchema } from '@/tools/paste/paste-schema.js';

/** Tool specification for the `paste` tool. */
export class PasteTool extends CatalogTool<PasteInput> {
  public constructor() {
    super(new PasteSchema(), new PasteHandler());
  }
}
