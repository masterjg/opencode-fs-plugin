import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { FileHandler } from '@/tools/filesystem/inspect/file/handler.js';
import type { FileInput } from '@/tools/filesystem/inspect/file/input.js';
import { FileSchema } from '@/tools/filesystem/inspect/file/schema.js';

/** Tool specification for the `file` tool. */
export class FileTool extends CatalogTool<FileInput> {
  public constructor() {
    super(new FileSchema(), new FileHandler());
  }
}
