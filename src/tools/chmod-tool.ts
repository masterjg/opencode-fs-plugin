import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { ChmodHandler } from '@/tools/chmod/chmod-handler.js';
import type { ChmodInput } from '@/tools/chmod/chmod-input.js';
import { ChmodSchema } from '@/tools/chmod/chmod-schema.js';

/** Tool specification for the `chmod` tool. */
export class ChmodTool extends CatalogTool<ChmodInput> {
  public constructor() {
    super(new ChmodSchema(), new ChmodHandler());
  }
}
