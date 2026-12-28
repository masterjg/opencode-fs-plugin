import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { TouchHandler } from '@/tools/touch/touch-handler.js';
import type { TouchInput } from '@/tools/touch/touch-input.js';
import { TouchSchema } from '@/tools/touch/touch-schema.js';

/** Tool specification for the `touch` tool. */
export class TouchTool extends CatalogTool<TouchInput> {
  public constructor() {
    super(new TouchSchema(), new TouchHandler());
  }
}
