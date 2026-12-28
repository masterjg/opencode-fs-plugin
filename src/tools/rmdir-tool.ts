import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { RmdirHandler } from '@/tools/rmdir/rmdir-handler.js';
import type { RmdirInput } from '@/tools/rmdir/rmdir-input.js';
import { RmdirSchema } from '@/tools/rmdir/rmdir-schema.js';

/** Tool specification for the `rmdir` tool. */
export class RmdirTool extends CatalogTool<RmdirInput> {
  public constructor() {
    super(new RmdirSchema(), new RmdirHandler());
  }
}
