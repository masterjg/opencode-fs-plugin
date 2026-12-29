import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { CatHandler } from '@/tools/text/read/cat/handler.js';
import type { CatInput } from '@/tools/text/read/cat/input.js';
import { CatSchema } from '@/tools/text/read/cat/schema.js';

/** Tool specification for the `cat` tool. */
export class CatTool extends CatalogTool<CatInput> {
  public constructor() {
    super(new CatSchema(), new CatHandler());
  }
}
