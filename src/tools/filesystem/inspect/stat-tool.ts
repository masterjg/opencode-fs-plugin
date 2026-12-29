import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { StatHandler } from '@/tools/filesystem/inspect/stat/handler.js';
import type { StatInput } from '@/tools/filesystem/inspect/stat/input.js';
import { StatSchema } from '@/tools/filesystem/inspect/stat/schema.js';

/** Tool specification for the `stat` tool. */
export class StatTool extends CatalogTool<StatInput> {
  public constructor() {
    super(new StatSchema(), new StatHandler());
  }
}
