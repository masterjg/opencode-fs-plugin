import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { GzipHandler } from '@/tools/archive/gzip/handler.js';
import type { GzipInput } from '@/tools/archive/gzip/input.js';
import { GzipSchema } from '@/tools/archive/gzip/schema.js';

/** Tool specification for the `gzip` tool. */
export class GzipTool extends CatalogTool<GzipInput> {
  public constructor() {
    super(new GzipSchema(), new GzipHandler());
  }
}
