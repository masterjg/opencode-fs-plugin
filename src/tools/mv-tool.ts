import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { MvHandler } from '@/tools/mv/mv-handler.js';
import type { MvInput } from '@/tools/mv/mv-input.js';
import { MvSchema } from '@/tools/mv/mv-schema.js';

/** Tool specification for the `mv` tool. */
export class MvTool extends CatalogTool<MvInput> {
  public constructor() {
    super(new MvSchema(), new MvHandler());
  }
}
