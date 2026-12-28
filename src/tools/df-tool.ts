import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { DfHandler } from '@/tools/df/df-handler.js';
import type { DfInput } from '@/tools/df/df-input.js';
import { DfSchema } from '@/tools/df/df-schema.js';

/** Tool specification for the `df` tool. */
export class DfTool extends CatalogTool<DfInput> {
  public constructor() {
    super(new DfSchema(), new DfHandler());
  }
}
