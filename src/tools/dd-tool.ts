import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { DdHandler } from '@/tools/dd/dd-handler.js';
import type { DdInput } from '@/tools/dd/dd-input.js';
import { DdSchema } from '@/tools/dd/dd-schema.js';

/** Tool specification for the `dd` tool. */
export class DdTool extends CatalogTool<DdInput> {
  public constructor() {
    super(new DdSchema(), new DdHandler());
  }
}
