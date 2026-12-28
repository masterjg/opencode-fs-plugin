import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { MktempHandler } from '@/tools/mktemp/mktemp-handler.js';
import type { MktempInput } from '@/tools/mktemp/mktemp-input.js';
import { MktempSchema } from '@/tools/mktemp/mktemp-schema.js';

/** Tool specification for the `mktemp` tool. */
export class MktempTool extends CatalogTool<MktempInput> {
  public constructor() {
    super(new MktempSchema(), new MktempHandler());
  }
}
