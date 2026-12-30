import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as TrHandler } from '@/tools/text/transform/tr/handler.js';
import type { Input as TrInput } from '@/tools/text/transform/tr/input.js';
import { Schema as TrSchema } from '@/tools/text/transform/tr/schema.js';

/**
 * Tool specification for the `tr` tool.
 */
export class TrTool extends CatalogTool<TrInput> {
  public constructor() {
    super(new TrSchema(), new TrHandler());
  }
}
