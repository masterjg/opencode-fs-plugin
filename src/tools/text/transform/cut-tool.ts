import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as CutHandler } from '@/tools/text/transform/cut/handler.js';
import type { Input as CutInput } from '@/tools/text/transform/cut/input.js';
import { Schema as CutSchema } from '@/tools/text/transform/cut/schema.js';

/**
 * Tool specification for the `cut` tool.
 */
export class CutTool extends CatalogTool<CutInput> {
  public constructor() {
    super(new CutSchema(), new CutHandler());
  }
}
