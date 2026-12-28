import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { HeadHandler } from '@/tools/head/head-handler.js';
import type { HeadInput } from '@/tools/head/head-input.js';
import { HeadSchema } from '@/tools/head/head-schema.js';

/** Tool specification for the `head` tool. */
export class HeadTool extends CatalogTool<HeadInput> {
  public constructor() {
    super(new HeadSchema(), new HeadHandler());
  }
}
