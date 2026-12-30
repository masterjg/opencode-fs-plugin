import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as MkdirHandler } from '@/tools/filesystem/create/mkdir/handler.js';
import type { Input as MkdirInput } from '@/tools/filesystem/create/mkdir/input.js';
import { Schema as MkdirSchema } from '@/tools/filesystem/create/mkdir/schema.js';

/**
 * Tool specification for the `mkdir` tool.
 */
export class MkdirTool extends CatalogTool<MkdirInput> {
  public constructor() {
    super(new MkdirSchema(), new MkdirHandler());
  }
}
