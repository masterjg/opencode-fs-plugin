import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { SedHandler } from '@/tools/sed/sed-handler.js';
import type { SedInput } from '@/tools/sed/sed-input.js';
import { SedSchema } from '@/tools/sed/sed-schema.js';

/** Tool specification for the `sed` tool. */
export class SedTool extends CatalogTool<SedInput> {
  public constructor() {
    super(new SedSchema(), new SedHandler());
  }
}
