import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { PipeHandler } from '@/tools/system/pipe/handler.js';
import type { PipeInput } from '@/tools/system/pipe/input.js';
import { PipeSchema } from '@/tools/system/pipe/schema.js';

/** Tool specification for the `pipe` tool. */
export class PipeTool extends CatalogTool<PipeInput> {
  public constructor() {
    super(new PipeSchema(), new PipeHandler());
  }
}
