import { ArHandler } from '@/tools/ar/ar-handler.js';
import type { ArInput } from '@/tools/ar/ar-input.js';
import { ArSchema } from '@/tools/ar/ar-schema.js';
import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';

/** Tool specification for the `ar` tool. */
export class ArTool extends CatalogTool<ArInput> {
  public constructor() {
    super(new ArSchema(), new ArHandler());
  }
}
