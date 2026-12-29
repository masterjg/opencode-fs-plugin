import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { RevHandler } from '@/tools/text/transform/rev/handler.js';
import type { RevInput } from '@/tools/text/transform/rev/input.js';
import { RevSchema } from '@/tools/text/transform/rev/schema.js';

/** Tool specification for the `rev` tool. */
export class RevTool extends CatalogTool<RevInput> {
  public constructor() {
    super(new RevSchema(), new RevHandler());
  }
}
