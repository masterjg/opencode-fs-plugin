import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as SortHandler } from '@/tools/text/transform/sort/handler.js';
import type { Input as SortInput } from '@/tools/text/transform/sort/input.js';
import { Schema as SortSchema } from '@/tools/text/transform/sort/schema.js';

/**
 * Tool specification for the `sort` tool.
 */
export class SortTool extends CatalogTool<SortInput> {
  public constructor() {
    super(new SortSchema(), new SortHandler());
  }
}
