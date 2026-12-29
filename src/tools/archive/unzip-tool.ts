import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { UnzipHandler } from '@/tools/archive/unzip/handler.js';
import type { UnzipInput } from '@/tools/archive/unzip/input.js';
import { UnzipSchema } from '@/tools/archive/unzip/schema.js';

/** Tool specification for the `unzip` tool. */
export class UnzipTool extends CatalogTool<UnzipInput> {
  public constructor() {
    super(new UnzipSchema(), new UnzipHandler());
  }
}
