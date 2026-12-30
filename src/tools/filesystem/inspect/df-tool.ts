import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as DfHandler } from '@/tools/filesystem/inspect/df/handler.js';
import type { Input as DfInput } from '@/tools/filesystem/inspect/df/input.js';
import { Schema as DfSchema } from '@/tools/filesystem/inspect/df/schema.js';

/**
 * Tool specification for the `df` tool.
 */
export class DfTool extends CatalogTool<DfInput> {
  public constructor() {
    super(new DfSchema(), new DfHandler());
  }
}
