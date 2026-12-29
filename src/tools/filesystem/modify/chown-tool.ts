import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { ChownHandler } from '@/tools/filesystem/modify/chown/handler.js';
import type { ChownInput } from '@/tools/filesystem/modify/chown/input.js';
import { ChownSchema } from '@/tools/filesystem/modify/chown/schema.js';

/** Tool specification for the `chown` tool. */
export class ChownTool extends CatalogTool<ChownInput> {
  public constructor() {
    super(new ChownSchema(), new ChownHandler());
  }
}
