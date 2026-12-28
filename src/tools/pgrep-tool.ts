import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { PgrepHandler } from '@/tools/pgrep/pgrep-handler.js';
import type { PgrepInput } from '@/tools/pgrep/pgrep-input.js';
import { PgrepSchema } from '@/tools/pgrep/pgrep-schema.js';

/** Tool specification for the `pgrep` tool. */
export class PgrepTool extends CatalogTool<PgrepInput> {
  public constructor() {
    super(new PgrepSchema(), new PgrepHandler());
  }
}
