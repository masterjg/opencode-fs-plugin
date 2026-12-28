import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { UniqHandler } from '@/tools/uniq/uniq-handler.js';
import type { UniqInput } from '@/tools/uniq/uniq-input.js';
import { UniqSchema } from '@/tools/uniq/uniq-schema.js';

/** Tool specification for the `uniq` tool. */
export class UniqTool extends CatalogTool<UniqInput> {
  public constructor() {
    super(new UniqSchema(), new UniqHandler());
  }
}
