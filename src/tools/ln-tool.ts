import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { LnHandler } from '@/tools/ln/ln-handler.js';
import type { LnInput } from '@/tools/ln/ln-input.js';
import { LnSchema } from '@/tools/ln/ln-schema.js';

/** Tool specification for the `ln` tool. */
export class LnTool extends CatalogTool<LnInput> {
  public constructor() {
    super(new LnSchema(), new LnHandler());
  }
}
