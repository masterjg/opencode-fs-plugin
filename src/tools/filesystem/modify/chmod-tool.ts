import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as ChmodHandler } from '@/tools/filesystem/modify/chmod/handler.js';
import type { Input as ChmodInput } from '@/tools/filesystem/modify/chmod/input.js';
import { Schema as ChmodSchema } from '@/tools/filesystem/modify/chmod/schema.js';

/**
 * Tool specification for the `chmod` tool.
 */
export class ChmodTool extends CatalogTool<ChmodInput> {
  public constructor() {
    super(new ChmodSchema(), new ChmodHandler());
  }
}
