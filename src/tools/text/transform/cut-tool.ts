import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { CutHandler } from '@/tools/text/transform/cut/handler.js';
import type { CutInput } from '@/tools/text/transform/cut/input.js';
import { CutSchema } from '@/tools/text/transform/cut/schema.js';

/** Tool specification for the `cut` tool. */
export class CutTool extends CatalogTool<CutInput> {
  public constructor() {
    super(new CutSchema(), new CutHandler());
  }
}
