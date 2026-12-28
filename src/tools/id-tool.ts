import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { IdHandler } from '@/tools/id/id-handler.js';
import type { IdInput } from '@/tools/id/id-input.js';
import { IdSchema } from '@/tools/id/id-schema.js';

/** Tool specification for the `id` tool. */
export class IdTool extends CatalogTool<IdInput> {
  public constructor() {
    super(new IdSchema(), new IdHandler());
  }
}
