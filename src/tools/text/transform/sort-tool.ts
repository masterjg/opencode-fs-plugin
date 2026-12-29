import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { SortHandler } from '@/tools/text/transform/sort/handler.js';
import type { SortInput } from '@/tools/text/transform/sort/input.js';
import { SortSchema } from '@/tools/text/transform/sort/schema.js';

/** Tool specification for the `sort` tool. */
export class SortTool extends CatalogTool<SortInput> {
  public constructor() {
    super(new SortSchema(), new SortHandler());
  }
}
