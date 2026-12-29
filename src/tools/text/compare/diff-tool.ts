import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { DiffHandler } from '@/tools/text/compare/diff/handler.js';
import type { DiffInput } from '@/tools/text/compare/diff/input.js';
import { DiffSchema } from '@/tools/text/compare/diff/schema.js';

/** Tool specification for the `diff` tool. */
export class DiffTool extends CatalogTool<DiffInput> {
  public constructor() {
    super(new DiffSchema(), new DiffHandler());
  }
}
