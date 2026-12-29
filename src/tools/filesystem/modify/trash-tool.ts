import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { TrashHandler } from '@/tools/filesystem/modify/trash/handler.js';
import type { TrashInput } from '@/tools/filesystem/modify/trash/input.js';
import { TrashSchema } from '@/tools/filesystem/modify/trash/schema.js';

/** Tool specification for the `trash` tool. */
export class TrashTool extends CatalogTool<TrashInput> {
  public constructor() {
    super(new TrashSchema(), new TrashHandler());
  }
}
