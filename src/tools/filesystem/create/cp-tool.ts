import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as CpHandler } from '@/tools/filesystem/create/cp/handler.js';
import type { Input as CpInput } from '@/tools/filesystem/create/cp/input.js';
import { Schema as CpSchema } from '@/tools/filesystem/create/cp/schema.js';

/**
 * Tool specification for the `cp` tool.
 */
export class CpTool extends CatalogTool<CpInput> {
  public constructor() {
    super(new CpSchema(), new CpHandler());
  }
}
