import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { GrepHandler } from '@/tools/search/grep/handler.js';
import type { GrepInput } from '@/tools/search/grep/input.js';
import { GrepSchema } from '@/tools/search/grep/schema.js';

/** Tool specification for the `grep` tool. */
export class GrepTool extends CatalogTool<GrepInput> {
  public constructor() {
    super(new GrepSchema(), new GrepHandler());
  }
}
