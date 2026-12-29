import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { KillHandler } from '@/tools/system/kill/handler.js';
import type { KillInput } from '@/tools/system/kill/input.js';
import { KillSchema } from '@/tools/system/kill/schema.js';

/** Tool specification for the `kill` tool. */
export class KillTool extends CatalogTool<KillInput> {
  public constructor() {
    super(new KillSchema(), new KillHandler());
  }
}
