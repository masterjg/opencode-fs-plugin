import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { CutHandler } from '@/tools/cut/cut-handler.js';
import type { CutInput } from '@/tools/cut/cut-input.js';
import { CutSchema } from '@/tools/cut/cut-schema.js';

/** Tool specification for the `cut` tool. */
export class CutTool extends CatalogTool<CutInput> {
  public constructor() {
    super(new CutSchema(), new CutHandler());
  }
}
