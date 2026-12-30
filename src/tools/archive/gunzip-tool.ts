import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as GunzipHandler } from '@/tools/archive/gunzip/handler.js';
import type { Input as GunzipInput } from '@/tools/archive/gunzip/input.js';
import { Schema as GunzipSchema } from '@/tools/archive/gunzip/schema.js';

/**
 * Tool specification for the `gunzip` tool.
 */
export class GunzipTool extends CatalogTool<GunzipInput> {
  public constructor() {
    super(new GunzipSchema(), new GunzipHandler());
  }
}
