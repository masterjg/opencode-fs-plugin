import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { SedHandler } from '@/tools/text/transform/sed/handler.js';
import type { SedInput } from '@/tools/text/transform/sed/input.js';
import { SedSchema } from '@/tools/text/transform/sed/schema.js';

/** Tool specification for the `sed` tool. */
export class SedTool extends CatalogTool<SedInput> {
  public constructor() {
    super(new SedSchema(), new SedHandler());
  }
}
