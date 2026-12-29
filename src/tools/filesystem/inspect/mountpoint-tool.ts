import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { MountpointHandler } from '@/tools/filesystem/inspect/mountpoint/handler.js';
import type { MountpointInput } from '@/tools/filesystem/inspect/mountpoint/input.js';
import { MountpointSchema } from '@/tools/filesystem/inspect/mountpoint/schema.js';

/** Tool specification for the `mountpoint` tool. */
export class MountpointTool extends CatalogTool<MountpointInput> {
  public constructor() {
    super(new MountpointSchema(), new MountpointHandler());
  }
}
