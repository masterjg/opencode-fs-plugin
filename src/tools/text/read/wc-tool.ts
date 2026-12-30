import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as WcHandler } from '@/tools/text/read/wc/handler.js';
import type { Input as WcInput } from '@/tools/text/read/wc/input.js';
import { Schema as WcSchema } from '@/tools/text/read/wc/schema.js';

/**
 * Tool specification for the `wc` tool.
 */
export class WcTool extends CatalogTool<WcInput> {
  public constructor() {
    super(new WcSchema(), new WcHandler());
  }
}
