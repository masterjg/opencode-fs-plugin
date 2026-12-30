import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as FileHandler } from '@/tools/filesystem/inspect/file/handler.js';
import type { Input as FileInput } from '@/tools/filesystem/inspect/file/input.js';
import { Schema as FileSchema } from '@/tools/filesystem/inspect/file/schema.js';

/**
 * Tool specification for the `file` tool.
 */
export class FileTool extends CatalogTool<FileInput> {
  public constructor() {
    super(new FileSchema(), new FileHandler());
  }
}
