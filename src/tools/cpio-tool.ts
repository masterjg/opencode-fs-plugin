import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { CpioHandler } from '@/tools/cpio/cpio-handler.js';
import type { CpioInput } from '@/tools/cpio/cpio-input.js';
import { CpioSchema } from '@/tools/cpio/cpio-schema.js';

/** Tool specification for the `cpio` tool. */
export class CpioTool extends CatalogTool<CpioInput> {
  public constructor() {
    super(new CpioSchema(), new CpioHandler());
  }
}
