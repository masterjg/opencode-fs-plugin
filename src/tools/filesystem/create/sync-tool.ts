import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { SyncHandler } from '@/tools/filesystem/create/sync/handler.js';
import type { SyncInput } from '@/tools/filesystem/create/sync/input.js';
import { SyncSchema } from '@/tools/filesystem/create/sync/schema.js';

/** Tool specification for the `sync` tool. */
export class SyncTool extends CatalogTool<SyncInput> {
  public constructor() {
    super(new SyncSchema(), new SyncHandler());
  }
}
