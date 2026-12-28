import { CatalogTool } from '@/core/schema/catalog-tool.js';
import { TruncateHandler } from '@/tools/truncate/truncate-handler.js';
import type { TruncateInput } from '@/tools/truncate/truncate-input.js';
import { TruncateSchema } from '@/tools/truncate/truncate-schema.js';

/** Tool specification for the `truncate` tool. */
export class TruncateTool extends CatalogTool<TruncateInput> {
  public constructor() {
    super(new TruncateSchema(), new TruncateHandler());
  }
}
