import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as LnHandler } from '@/tools/filesystem/create/ln/handler.js';
import type { Input as LnInput } from '@/tools/filesystem/create/ln/input.js';
import { Schema as LnSchema } from '@/tools/filesystem/create/ln/schema.js';

/**
 * Tool specification for the `ln` tool.
 */
export class LnTool extends CatalogTool<LnInput> {
  public constructor() {
    super(new LnSchema(), new LnHandler());
  }
}
