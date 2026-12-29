import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { DdHandler } from '@/tools/filesystem/create/dd/handler.js';
import type { DdInput } from '@/tools/filesystem/create/dd/input.js';
import { DdSchema } from '@/tools/filesystem/create/dd/schema.js';

/** Tool specification for the `dd` tool. */
export class DdTool extends CatalogTool<DdInput> {
  public constructor() {
    super(new DdSchema(), new DdHandler());
  }
}
