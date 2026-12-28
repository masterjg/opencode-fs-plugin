import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { ReadlinkHandler } from '@/tools/readlink/readlink-handler.js';
import type { ReadlinkInput } from '@/tools/readlink/readlink-input.js';
import { ReadlinkSchema } from '@/tools/readlink/readlink-schema.js';

/** Tool specification for the `readlink` tool. */
export class ReadlinkTool extends CatalogTool<ReadlinkInput> {
  public constructor() {
    super(new ReadlinkSchema(), new ReadlinkHandler());
  }
}
