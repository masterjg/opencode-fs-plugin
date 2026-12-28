import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { SortHandler } from '@/tools/sort/sort-handler.js';
import type { SortInput } from '@/tools/sort/sort-input.js';
import { SortSchema } from '@/tools/sort/sort-schema.js';

/** Tool specification for the `sort` tool. */
export class SortTool extends CatalogTool<SortInput> {
  public constructor() {
    super(new SortSchema(), new SortHandler());
  }
}
