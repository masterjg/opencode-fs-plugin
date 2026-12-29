import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { OdHandler } from '@/tools/text/read/od/handler.js';
import type { OdInput } from '@/tools/text/read/od/input.js';
import { OdSchema } from '@/tools/text/read/od/schema.js';

/** Tool specification for the `od` tool. */
export class OdTool extends CatalogTool<OdInput> {
  public constructor() {
    super(new OdSchema(), new OdHandler());
  }
}
