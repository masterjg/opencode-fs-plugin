import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { CatHandler } from '@/tools/cat/cat-handler.js';
import type { CatInput } from '@/tools/cat/cat-input.js';
import { CatSchema } from '@/tools/cat/cat-schema.js';

/** Tool specification for the `cat` tool. */
export class CatTool extends CatalogTool<CatInput> {
  public constructor() {
    super(new CatSchema(), new CatHandler());
  }
}
