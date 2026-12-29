import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { DuHandler } from '@/tools/filesystem/inspect/du/handler.js';
import type { DuInput } from '@/tools/filesystem/inspect/du/input.js';
import { DuSchema } from '@/tools/filesystem/inspect/du/schema.js';

/** Tool specification for the `du` tool. */
export class DuTool extends CatalogTool<DuInput> {
  public constructor() {
    super(new DuSchema(), new DuHandler());
  }
}
