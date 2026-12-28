import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { FileHandler } from '@/tools/file/file-handler.js';
import type { FileInput } from '@/tools/file/file-input.js';
import { FileSchema } from '@/tools/file/file-schema.js';

/** Tool specification for the `file` tool. */
export class FileTool extends CatalogTool<FileInput> {
  public constructor() {
    super(new FileSchema(), new FileHandler());
  }
}
