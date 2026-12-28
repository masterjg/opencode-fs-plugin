import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { RevHandler } from '@/tools/rev/rev-handler.js';
import type { RevInput } from '@/tools/rev/rev-input.js';
import { RevSchema } from '@/tools/rev/rev-schema.js';

/** Tool specification for the `rev` tool. */
export class RevTool extends CatalogTool<RevInput> {
  public constructor() {
    super(new RevSchema(), new RevHandler());
  }
}
