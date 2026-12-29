import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { CpioHandler } from '@/tools/archive/cpio/handler.js';
import type { CpioInput } from '@/tools/archive/cpio/input.js';
import { CpioSchema } from '@/tools/archive/cpio/schema.js';

/** Tool specification for the `cpio` tool. */
export class CpioTool extends CatalogTool<CpioInput> {
  public constructor() {
    super(new CpioSchema(), new CpioHandler());
  }
}
