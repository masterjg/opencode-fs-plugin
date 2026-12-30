import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as StatHandler } from '@/tools/filesystem/inspect/stat/handler.js';
import type { Input as StatInput } from '@/tools/filesystem/inspect/stat/input.js';
import { Schema as StatSchema } from '@/tools/filesystem/inspect/stat/schema.js';

/**
 * Tool specification for the `stat` tool.
 */
export class StatTool extends CatalogTool<StatInput> {
  public constructor() {
    super(new StatSchema(), new StatHandler());
  }
}
