import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { GzipHandler } from '@/tools/gzip/gzip-handler.js';
import type { GzipInput } from '@/tools/gzip/gzip-input.js';
import { GzipSchema } from '@/tools/gzip/gzip-schema.js';

/** Tool specification for the `gzip` tool. */
export class GzipTool extends CatalogTool<GzipInput> {
  public constructor() {
    super(new GzipSchema(), new GzipHandler());
  }
}
