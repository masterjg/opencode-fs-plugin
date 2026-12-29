import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { RmdirHandler } from '@/tools/filesystem/modify/rmdir/handler.js';
import type { RmdirInput } from '@/tools/filesystem/modify/rmdir/input.js';
import { RmdirSchema } from '@/tools/filesystem/modify/rmdir/schema.js';

/** Tool specification for the `rmdir` tool. */
export class RmdirTool extends CatalogTool<RmdirInput> {
  public constructor() {
    super(new RmdirSchema(), new RmdirHandler());
  }
}
