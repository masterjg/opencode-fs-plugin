import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as NlHandler } from '@/tools/text/read/nl/handler.js';
import type { Input as NlInput } from '@/tools/text/read/nl/input.js';
import { Schema as NlSchema } from '@/tools/text/read/nl/schema.js';

/**
 * Tool specification for the `nl` tool.
 */
export class NlTool extends CatalogTool<NlInput> {
  public constructor() {
    super(new NlSchema(), new NlHandler());
  }
}
