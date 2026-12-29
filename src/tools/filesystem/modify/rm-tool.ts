import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { RmHandler } from '@/tools/filesystem/modify/rm/handler.js';
import type { RmInput } from '@/tools/filesystem/modify/rm/input.js';
import { RmSchema } from '@/tools/filesystem/modify/rm/schema.js';

/** Tool specification for the `rm` tool. */
export class RmTool extends CatalogTool<RmInput> {
  public constructor() {
    super(new RmSchema(), new RmHandler());
  }
}
