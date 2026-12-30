import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as HeadHandler } from '@/tools/text/read/head/handler.js';
import type { Input as HeadInput } from '@/tools/text/read/head/input.js';
import { Schema as HeadSchema } from '@/tools/text/read/head/schema.js';

/**
 * Tool specification for the `head` tool.
 */
export class HeadTool extends CatalogTool<HeadInput> {
  public constructor() {
    super(new HeadSchema(), new HeadHandler());
  }
}
