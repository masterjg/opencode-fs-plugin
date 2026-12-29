import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { TacHandler } from '@/tools/text/read/tac/handler.js';
import type { TacInput } from '@/tools/text/read/tac/input.js';
import { TacSchema } from '@/tools/text/read/tac/schema.js';

/** Tool specification for the `tac` tool. */
export class TacTool extends CatalogTool<TacInput> {
  public constructor() {
    super(new TacSchema(), new TacHandler());
  }
}
