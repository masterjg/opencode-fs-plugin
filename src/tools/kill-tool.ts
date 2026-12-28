import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { KillHandler } from '@/tools/kill/kill-handler.js';
import type { KillInput } from '@/tools/kill/kill-input.js';
import { KillSchema } from '@/tools/kill/kill-schema.js';

/** Tool specification for the `kill` tool. */
export class KillTool extends CatalogTool<KillInput> {
  public constructor() {
    super(new KillSchema(), new KillHandler());
  }
}
