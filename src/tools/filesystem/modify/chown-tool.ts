import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as ChownHandler } from '@/tools/filesystem/modify/chown/handler.js';
import type { Input as ChownInput } from '@/tools/filesystem/modify/chown/input.js';
import { Schema as ChownSchema } from '@/tools/filesystem/modify/chown/schema.js';

/**
 * Tool specification for the `chown` tool.
 */
export class ChownTool extends CatalogTool<ChownInput> {
  public constructor() {
    super(new ChownSchema(), new ChownHandler());
  }
}
