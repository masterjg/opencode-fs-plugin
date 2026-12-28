import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { DiffHandler } from '@/tools/diff/diff-handler.js';
import type { DiffInput } from '@/tools/diff/diff-input.js';
import { DiffSchema } from '@/tools/diff/diff-schema.js';

/** Tool specification for the `diff` tool. */
export class DiffTool extends CatalogTool<DiffInput> {
  public constructor() {
    super(new DiffSchema(), new DiffHandler());
  }
}
