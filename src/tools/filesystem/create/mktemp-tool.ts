import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as MktempHandler } from '@/tools/filesystem/create/mktemp/handler.js';
import type { Input as MktempInput } from '@/tools/filesystem/create/mktemp/input.js';
import { Schema as MktempSchema } from '@/tools/filesystem/create/mktemp/schema.js';

/**
 * Tool specification for the `mktemp` tool.
 */
export class MktempTool extends CatalogTool<MktempInput> {
  public constructor() {
    super(new MktempSchema(), new MktempHandler());
  }
}
