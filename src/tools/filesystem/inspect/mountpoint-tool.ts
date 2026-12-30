import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as MountpointHandler } from '@/tools/filesystem/inspect/mountpoint/handler.js';
import type { Input as MountpointInput } from '@/tools/filesystem/inspect/mountpoint/input.js';
import { Schema as MountpointSchema } from '@/tools/filesystem/inspect/mountpoint/schema.js';

/**
 * Tool specification for the `mountpoint` tool.
 */
export class MountpointTool extends CatalogTool<MountpointInput> {
  public constructor() {
    super(new MountpointSchema(), new MountpointHandler());
  }
}
