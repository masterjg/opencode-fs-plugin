import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { TailHandler } from '@/tools/tail/tail-handler.js';
import type { TailInput } from '@/tools/tail/tail-input.js';
import { TailSchema } from '@/tools/tail/tail-schema.js';

/** Tool specification for the `tail` tool. */
export class TailTool extends CatalogTool<TailInput> {
  public constructor() {
    super(new TailSchema(), new TailHandler());
  }
}
