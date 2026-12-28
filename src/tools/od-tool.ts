import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { OdHandler } from '@/tools/od/od-handler.js';
import type { OdInput } from '@/tools/od/od-input.js';
import { OdSchema } from '@/tools/od/od-schema.js';

/** Tool specification for the `od` tool. */
export class OdTool extends CatalogTool<OdInput> {
  public constructor() {
    super(new OdSchema(), new OdHandler());
  }
}
