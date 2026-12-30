import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as RevHandler } from '@/tools/text/transform/rev/handler.js';
import type { Input as RevInput } from '@/tools/text/transform/rev/input.js';
import { Schema as RevSchema } from '@/tools/text/transform/rev/schema.js';

/**
 * Tool specification for the `rev` tool.
 */
export class RevTool extends CatalogTool<RevInput> {
  public constructor() {
    super(new RevSchema(), new RevHandler());
  }
}
