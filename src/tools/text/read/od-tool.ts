import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as OdHandler } from '@/tools/text/read/od/handler.js';
import type { Input as OdInput } from '@/tools/text/read/od/input.js';
import { Schema as OdSchema } from '@/tools/text/read/od/schema.js';

/**
 * Tool specification for the `od` tool.
 */
export class OdTool extends CatalogTool<OdInput> {
  public constructor() {
    super(new OdSchema(), new OdHandler());
  }
}
