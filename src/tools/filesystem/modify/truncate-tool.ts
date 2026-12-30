import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as TruncateHandler } from '@/tools/filesystem/modify/truncate/handler.js';
import type { Input as TruncateInput } from '@/tools/filesystem/modify/truncate/input.js';
import { Schema as TruncateSchema } from '@/tools/filesystem/modify/truncate/schema.js';

/**
 * Tool specification for the `truncate` tool.
 */
export class TruncateTool extends CatalogTool<TruncateInput> {
  public constructor() {
    super(new TruncateSchema(), new TruncateHandler());
  }
}
