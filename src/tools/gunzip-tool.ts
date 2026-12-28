import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { GunzipHandler } from '@/tools/gunzip/gunzip-handler.js';
import type { GunzipInput } from '@/tools/gunzip/gunzip-input.js';
import { GunzipSchema } from '@/tools/gunzip/gunzip-schema.js';

/** Tool specification for the `gunzip` tool. */
export class GunzipTool extends CatalogTool<GunzipInput> {
  public constructor() {
    super(new GunzipSchema(), new GunzipHandler());
  }
}
