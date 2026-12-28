import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { MountpointHandler } from '@/tools/mountpoint/mountpoint-handler.js';
import type { MountpointInput } from '@/tools/mountpoint/mountpoint-input.js';
import { MountpointSchema } from '@/tools/mountpoint/mountpoint-schema.js';

/** Tool specification for the `mountpoint` tool. */
export class MountpointTool extends CatalogTool<MountpointInput> {
  public constructor() {
    super(new MountpointSchema(), new MountpointHandler());
  }
}
