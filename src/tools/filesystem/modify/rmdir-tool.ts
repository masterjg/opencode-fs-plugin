import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as RmdirHandler } from '@/tools/filesystem/modify/rmdir/handler.js';
import type { Input as RmdirInput } from '@/tools/filesystem/modify/rmdir/input.js';
import { Schema as RmdirSchema } from '@/tools/filesystem/modify/rmdir/schema.js';

/**
 * Tool specification for the `rmdir` tool.
 */
export class RmdirTool extends CatalogTool<RmdirInput> {
  public constructor() {
    super(new RmdirSchema(), new RmdirHandler());
  }
}
