import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as UnzipHandler } from '@/tools/archive/unzip/handler.js';
import type { Input as UnzipInput } from '@/tools/archive/unzip/input.js';
import { Schema as UnzipSchema } from '@/tools/archive/unzip/schema.js';

/**
 * Tool specification for the `unzip` tool.
 */
export class UnzipTool extends CatalogTool<UnzipInput> {
  public constructor() {
    super(new UnzipSchema(), new UnzipHandler());
  }
}
