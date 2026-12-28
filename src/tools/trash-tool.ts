import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { TrashHandler } from '@/tools/trash/trash-handler.js';
import type { TrashInput } from '@/tools/trash/trash-input.js';
import { TrashSchema } from '@/tools/trash/trash-schema.js';

/** Tool specification for the `trash` tool. */
export class TrashTool extends CatalogTool<TrashInput> {
  public constructor() {
    super(new TrashSchema(), new TrashHandler());
  }
}
