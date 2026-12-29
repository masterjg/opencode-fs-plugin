import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { MkdirHandler } from '@/tools/filesystem/create/mkdir/handler.js';
import type { MkdirInput } from '@/tools/filesystem/create/mkdir/input.js';
import { MkdirSchema } from '@/tools/filesystem/create/mkdir/schema.js';

/** Tool specification for the `mkdir` tool. */
export class MkdirTool extends CatalogTool<MkdirInput> {
  public constructor() {
    super(new MkdirSchema(), new MkdirHandler());
  }
}
