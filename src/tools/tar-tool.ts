import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { TarHandler } from '@/tools/tar/tar-handler.js';
import type { TarInput } from '@/tools/tar/tar-input.js';
import { TarSchema } from '@/tools/tar/tar-schema.js';

/** Tool specification for the `tar` tool. */
export class TarTool extends CatalogTool<TarInput> {
  public constructor() {
    super(new TarSchema(), new TarHandler());
  }
}
