import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as UnameHandler } from '@/tools/system/uname/handler.js';
import type { Input as UnameInput } from '@/tools/system/uname/input.js';
import { Schema as UnameSchema } from '@/tools/system/uname/schema.js';

/**
 * Tool specification for the `uname` tool.
 */
export class UnameTool extends CatalogTool<UnameInput> {
  public constructor() {
    super(new UnameSchema(), new UnameHandler());
  }
}
