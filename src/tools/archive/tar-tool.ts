import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { TarHandler } from '@/tools/archive/tar/handler.js';
import type { TarInput } from '@/tools/archive/tar/input.js';
import { TarSchema } from '@/tools/archive/tar/schema.js';

/** Tool specification for the `tar` tool. */
export class TarTool extends CatalogTool<TarInput> {
  public constructor() {
    super(new TarSchema(), new TarHandler());
  }
}
