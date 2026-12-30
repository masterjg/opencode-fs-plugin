import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as SyncHandler } from '@/tools/filesystem/create/sync/handler.js';
import type { Input as SyncInput } from '@/tools/filesystem/create/sync/input.js';
import { Schema as SyncSchema } from '@/tools/filesystem/create/sync/schema.js';

/**
 * Tool specification for the `sync` tool.
 */
export class SyncTool extends CatalogTool<SyncInput> {
  public constructor() {
    super(new SyncSchema(), new SyncHandler());
  }
}
