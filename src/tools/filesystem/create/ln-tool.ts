import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { LnHandler } from '@/tools/filesystem/create/ln/handler.js';
import type { LnInput } from '@/tools/filesystem/create/ln/input.js';
import { LnSchema } from '@/tools/filesystem/create/ln/schema.js';

/** Tool specification for the `ln` tool. */
export class LnTool extends CatalogTool<LnInput> {
  public constructor() {
    super(new LnSchema(), new LnHandler());
  }
}
