import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { ZipHandler } from '@/tools/zip/zip-handler.js';
import type { ZipInput } from '@/tools/zip/zip-input.js';
import { ZipSchema } from '@/tools/zip/zip-schema.js';

/** Tool specification for the `zip` tool. */
export class ZipTool extends CatalogTool<ZipInput> {
  public constructor() {
    super(new ZipSchema(), new ZipHandler());
  }
}
