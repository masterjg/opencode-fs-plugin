import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as TailHandler } from '@/tools/text/read/tail/handler.js';
import type { Input as TailInput } from '@/tools/text/read/tail/input.js';
import { Schema as TailSchema } from '@/tools/text/read/tail/schema.js';

/**
 * Tool specification for the `tail` tool.
 */
export class TailTool extends CatalogTool<TailInput> {
  public constructor() {
    super(new TailSchema(), new TailHandler());
  }
}
