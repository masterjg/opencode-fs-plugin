import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { RmHandler } from '@/tools/rm/rm-handler.js';
import type { RmInput } from '@/tools/rm/rm-input.js';
import { RmSchema } from '@/tools/rm/rm-schema.js';

/** Tool specification for the `rm` tool. */
export class RmTool extends CatalogTool<RmInput> {
  public constructor() {
    super(new RmSchema(), new RmHandler());
  }
}
