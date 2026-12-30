import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as IdHandler } from '@/tools/system/id/handler.js';
import type { Input as IdInput } from '@/tools/system/id/input.js';
import { Schema as IdSchema } from '@/tools/system/id/schema.js';

/**
 * Tool specification for the `id` tool.
 */
export class IdTool extends CatalogTool<IdInput> {
  public constructor() {
    super(new IdSchema(), new IdHandler());
  }
}
