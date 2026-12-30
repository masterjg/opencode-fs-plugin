import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as SedHandler } from '@/tools/text/transform/sed/handler.js';
import type { Input as SedInput } from '@/tools/text/transform/sed/input.js';
import { Schema as SedSchema } from '@/tools/text/transform/sed/schema.js';

/**
 * Tool specification for the `sed` tool.
 */
export class SedTool extends CatalogTool<SedInput> {
  public constructor() {
    super(new SedSchema(), new SedHandler());
  }
}
