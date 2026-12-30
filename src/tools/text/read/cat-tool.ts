import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as CatHandler } from '@/tools/text/read/cat/handler.js';
import type { Input as CatInput } from '@/tools/text/read/cat/input.js';
import { Schema as CatSchema } from '@/tools/text/read/cat/schema.js';

/**
 * Tool specification for the `cat` tool.
 */
export class CatTool extends CatalogTool<CatInput> {
  public constructor() {
    super(new CatSchema(), new CatHandler());
  }
}
