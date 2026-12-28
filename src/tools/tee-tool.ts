import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { TeeHandler } from '@/tools/tee/tee-handler.js';
import type { TeeInput } from '@/tools/tee/tee-input.js';
import { TeeSchema } from '@/tools/tee/tee-schema.js';

/** Tool specification for the `tee` tool. */
export class TeeTool extends CatalogTool<TeeInput> {
  public constructor() {
    super(new TeeSchema(), new TeeHandler());
  }
}
