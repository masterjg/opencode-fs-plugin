import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as LsHandler } from '@/tools/filesystem/inspect/ls/handler.js';
import type { Input as LsInput } from '@/tools/filesystem/inspect/ls/input.js';
import { Schema as LsSchema } from '@/tools/filesystem/inspect/ls/schema.js';

/**
 * Tool specification for the `ls` tool.
 */
export class LsTool extends CatalogTool<LsInput> {
  public constructor() {
    super(new LsSchema(), new LsHandler());
  }
}
