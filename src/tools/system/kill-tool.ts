import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as KillHandler } from '@/tools/system/kill/handler.js';
import type { Input as KillInput } from '@/tools/system/kill/input.js';
import { Schema as KillSchema } from '@/tools/system/kill/schema.js';

/**
 * Tool specification for the `kill` tool.
 */
export class KillTool extends CatalogTool<KillInput> {
  public constructor() {
    super(new KillSchema(), new KillHandler());
  }
}
