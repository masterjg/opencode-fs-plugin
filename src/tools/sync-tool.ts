import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { SyncHandler } from '@/tools/sync/sync-handler.js';
import type { SyncInput } from '@/tools/sync/sync-input.js';
import { SyncSchema } from '@/tools/sync/sync-schema.js';

/** Tool specification for the `sync` tool. */
export class SyncTool extends CatalogTool<SyncInput> {
  public constructor() {
    super(new SyncSchema(), new SyncHandler());
  }
}
