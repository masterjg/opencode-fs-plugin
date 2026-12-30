import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as DuHandler } from '@/tools/filesystem/inspect/du/handler.js';
import type { Input as DuInput } from '@/tools/filesystem/inspect/du/input.js';
import { Schema as DuSchema } from '@/tools/filesystem/inspect/du/schema.js';

/**
 * Tool specification for the `du` tool.
 */
export class DuTool extends CatalogTool<DuInput> {
  public constructor() {
    super(new DuSchema(), new DuHandler());
  }
}
