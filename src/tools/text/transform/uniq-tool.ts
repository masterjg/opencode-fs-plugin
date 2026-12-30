import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as UniqHandler } from '@/tools/text/transform/uniq/handler.js';
import type { Input as UniqInput } from '@/tools/text/transform/uniq/input.js';
import { Schema as UniqSchema } from '@/tools/text/transform/uniq/schema.js';

/**
 * Tool specification for the `uniq` tool.
 */
export class UniqTool extends CatalogTool<UniqInput> {
  public constructor() {
    super(new UniqSchema(), new UniqHandler());
  }
}
