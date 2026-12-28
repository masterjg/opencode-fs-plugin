import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { UnzipHandler } from '@/tools/unzip/unzip-handler.js';
import type { UnzipInput } from '@/tools/unzip/unzip-input.js';
import { UnzipSchema } from '@/tools/unzip/unzip-schema.js';

/** Tool specification for the `unzip` tool. */
export class UnzipTool extends CatalogTool<UnzipInput> {
  public constructor() {
    super(new UnzipSchema(), new UnzipHandler());
  }
}
