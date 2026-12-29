import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { ReadlinkHandler } from '@/tools/filesystem/inspect/readlink/handler.js';
import type { ReadlinkInput } from '@/tools/filesystem/inspect/readlink/input.js';
import { ReadlinkSchema } from '@/tools/filesystem/inspect/readlink/schema.js';

/** Tool specification for the `readlink` tool. */
export class ReadlinkTool extends CatalogTool<ReadlinkInput> {
  public constructor() {
    super(new ReadlinkSchema(), new ReadlinkHandler());
  }
}
