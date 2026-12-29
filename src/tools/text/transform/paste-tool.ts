import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { PasteHandler } from '@/tools/text/transform/paste/handler.js';
import type { PasteInput } from '@/tools/text/transform/paste/input.js';
import { PasteSchema } from '@/tools/text/transform/paste/schema.js';

/** Tool specification for the `paste` tool. */
export class PasteTool extends CatalogTool<PasteInput> {
  public constructor() {
    super(new PasteSchema(), new PasteHandler());
  }
}
