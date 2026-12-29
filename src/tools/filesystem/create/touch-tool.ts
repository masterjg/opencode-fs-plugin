import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { TouchHandler } from '@/tools/filesystem/create/touch/handler.js';
import type { TouchInput } from '@/tools/filesystem/create/touch/input.js';
import { TouchSchema } from '@/tools/filesystem/create/touch/schema.js';

/** Tool specification for the `touch` tool. */
export class TouchTool extends CatalogTool<TouchInput> {
  public constructor() {
    super(new TouchSchema(), new TouchHandler());
  }
}
