import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { WcHandler } from '@/tools/wc/wc-handler.js';
import type { WcInput } from '@/tools/wc/wc-input.js';
import { WcSchema } from '@/tools/wc/wc-schema.js';

/** Tool specification for the `wc` tool. */
export class WcTool extends CatalogTool<WcInput> {
  public constructor() {
    super(new WcSchema(), new WcHandler());
  }
}
