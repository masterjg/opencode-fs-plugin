import { CatalogTool } from '@/core/schema/catalog-tool.js';
import { UnameHandler } from '@/tools/uname/uname-handler.js';
import type { UnameInput } from '@/tools/uname/uname-input.js';
import { UnameSchema } from '@/tools/uname/uname-schema.js';

/** Tool specification for the `uname` tool. */
export class UnameTool extends CatalogTool<UnameInput> {
  public constructor() {
    super(new UnameSchema(), new UnameHandler());
  }
}
