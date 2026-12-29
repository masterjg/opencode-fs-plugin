import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { DfHandler } from '@/tools/filesystem/inspect/df/handler.js';
import type { DfInput } from '@/tools/filesystem/inspect/df/input.js';
import { DfSchema } from '@/tools/filesystem/inspect/df/schema.js';

/** Tool specification for the `df` tool. */
export class DfTool extends CatalogTool<DfInput> {
  public constructor() {
    super(new DfSchema(), new DfHandler());
  }
}
