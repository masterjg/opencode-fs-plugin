import { ArHandler } from '@/tools/archive/ar/handler.js';
import type { ArInput } from '@/tools/archive/ar/input.js';
import { ArSchema } from '@/tools/archive/ar/schema.js';
import { CatalogTool } from '@/core/schema/catalog/tool.js';

/** Tool specification for the `ar` tool. */
export class ArTool extends CatalogTool<ArInput> {
  public constructor() {
    super(new ArSchema(), new ArHandler());
  }
}
