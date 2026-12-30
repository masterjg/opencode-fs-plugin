import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as ZipHandler } from '@/tools/archive/zip/handler.js';
import type { Input as ZipInput } from '@/tools/archive/zip/input.js';
import { Schema as ZipSchema } from '@/tools/archive/zip/schema.js';

/**
 * Tool specification for the `zip` tool.
 */
export class ZipTool extends CatalogTool<ZipInput> {
  public constructor() {
    super(new ZipSchema(), new ZipHandler());
  }
}
