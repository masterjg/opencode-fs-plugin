import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as GrepHandler } from '@/tools/search/grep/handler.js';
import type { Input as GrepInput } from '@/tools/search/grep/input.js';
import { Schema as GrepSchema } from '@/tools/search/grep/schema.js';

/**
 * Tool specification for the `grep` tool.
 */
export class GrepTool extends CatalogTool<GrepInput> {
  public constructor() {
    super(new GrepSchema(), new GrepHandler());
  }
}
