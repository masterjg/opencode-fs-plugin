import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { MktempHandler } from '@/tools/filesystem/create/mktemp/handler.js';
import type { MktempInput } from '@/tools/filesystem/create/mktemp/input.js';
import { MktempSchema } from '@/tools/filesystem/create/mktemp/schema.js';

/** Tool specification for the `mktemp` tool. */
export class MktempTool extends CatalogTool<MktempInput> {
  public constructor() {
    super(new MktempSchema(), new MktempHandler());
  }
}
