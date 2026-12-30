import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as PgrepHandler } from '@/tools/system/pgrep/handler.js';
import type { Input as PgrepInput } from '@/tools/system/pgrep/input.js';
import { Schema as PgrepSchema } from '@/tools/system/pgrep/schema.js';

/**
 * Tool specification for the `pgrep` tool.
 */
export class PgrepTool extends CatalogTool<PgrepInput> {
  public constructor() {
    super(new PgrepSchema(), new PgrepHandler());
  }
}
