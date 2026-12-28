import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { GrepHandler } from '@/tools/grep/grep-handler.js';
import type { GrepInput } from '@/tools/grep/grep-input.js';
import { GrepSchema } from '@/tools/grep/grep-schema.js';

/** Tool specification for the `grep` tool. */
export class GrepTool extends CatalogTool<GrepInput> {
  public constructor() {
    super(new GrepSchema(), new GrepHandler());
  }
}
