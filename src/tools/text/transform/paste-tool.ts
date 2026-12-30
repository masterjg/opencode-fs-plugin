import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as PasteHandler } from '@/tools/text/transform/paste/handler.js';
import type { Input as PasteInput } from '@/tools/text/transform/paste/input.js';
import { Schema as PasteSchema } from '@/tools/text/transform/paste/schema.js';

/**
 * Tool specification for the `paste` tool.
 */
export class PasteTool extends CatalogTool<PasteInput> {
  public constructor() {
    super(new PasteSchema(), new PasteHandler());
  }
}
