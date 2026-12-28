import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { PipeHandler } from '@/tools/pipe/pipe-handler.js';
import type { PipeInput } from '@/tools/pipe/pipe-input.js';
import { PipeSchema } from '@/tools/pipe/pipe-schema.js';

/** Tool specification for the `pipe` tool. */
export class PipeTool extends CatalogTool<PipeInput> {
  public constructor() {
    super(new PipeSchema(), new PipeHandler());
  }
}
