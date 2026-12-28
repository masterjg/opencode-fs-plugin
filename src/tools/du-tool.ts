import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { DuHandler } from '@/tools/du/du-handler.js';
import type { DuInput } from '@/tools/du/du-input.js';
import { DuSchema } from '@/tools/du/du-schema.js';

/** Tool specification for the `du` tool. */
export class DuTool extends CatalogTool<DuInput> {
  public constructor() {
    super(new DuSchema(), new DuHandler());
  }
}
