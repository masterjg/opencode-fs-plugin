import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { TrHandler } from '@/tools/tr/tr-handler.js';
import type { TrInput } from '@/tools/tr/tr-input.js';
import { TrSchema } from '@/tools/tr/tr-schema.js';

/** Tool specification for the `tr` tool. */
export class TrTool extends CatalogTool<TrInput> {
  public constructor() {
    super(new TrSchema(), new TrHandler());
  }
}
