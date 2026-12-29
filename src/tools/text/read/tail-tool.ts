import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { TailHandler } from '@/tools/text/read/tail/handler.js';
import type { TailInput } from '@/tools/text/read/tail/input.js';
import { TailSchema } from '@/tools/text/read/tail/schema.js';

/** Tool specification for the `tail` tool. */
export class TailTool extends CatalogTool<TailInput> {
  public constructor() {
    super(new TailSchema(), new TailHandler());
  }
}
