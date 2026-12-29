import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { WcHandler } from '@/tools/text/read/wc/handler.js';
import type { WcInput } from '@/tools/text/read/wc/input.js';
import { WcSchema } from '@/tools/text/read/wc/schema.js';

/** Tool specification for the `wc` tool. */
export class WcTool extends CatalogTool<WcInput> {
  public constructor() {
    super(new WcSchema(), new WcHandler());
  }
}
