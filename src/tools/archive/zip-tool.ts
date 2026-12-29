import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { ZipHandler } from '@/tools/archive/zip/handler.js';
import type { ZipInput } from '@/tools/archive/zip/input.js';
import { ZipSchema } from '@/tools/archive/zip/schema.js';

/** Tool specification for the `zip` tool. */
export class ZipTool extends CatalogTool<ZipInput> {
  public constructor() {
    super(new ZipSchema(), new ZipHandler());
  }
}
