import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { FindHandler } from '@/tools/find/find-handler.js';
import type { FindInput } from '@/tools/find/find-input.js';
import { FindSchema } from '@/tools/find/find-schema.js';

/** Tool specification for the `find` tool. */
export class FindTool extends CatalogTool<FindInput> {
  public constructor() {
    super(new FindSchema(), new FindHandler());
  }
}
