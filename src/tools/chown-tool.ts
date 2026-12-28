import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { ChownHandler } from '@/tools/chown/chown-handler.js';
import type { ChownInput } from '@/tools/chown/chown-input.js';
import { ChownSchema } from '@/tools/chown/chown-schema.js';

/** Tool specification for the `chown` tool. */
export class ChownTool extends CatalogTool<ChownInput> {
  public constructor() {
    super(new ChownSchema(), new ChownHandler());
  }
}
