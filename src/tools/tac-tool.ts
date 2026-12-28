import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { TacHandler } from '@/tools/tac/tac-handler.js';
import type { TacInput } from '@/tools/tac/tac-input.js';
import { TacSchema } from '@/tools/tac/tac-schema.js';

/** Tool specification for the `tac` tool. */
export class TacTool extends CatalogTool<TacInput> {
  public constructor() {
    super(new TacSchema(), new TacHandler());
  }
}
