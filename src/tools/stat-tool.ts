import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { StatHandler } from '@/tools/stat/stat-handler.js';
import type { StatInput } from '@/tools/stat/stat-input.js';
import { StatSchema } from '@/tools/stat/stat-schema.js';

/** Tool specification for the `stat` tool. */
export class StatTool extends CatalogTool<StatInput> {
  public constructor() {
    super(new StatSchema(), new StatHandler());
  }
}
