import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { CpHandler } from '@/tools/cp/cp-handler.js';
import type { CpInput } from '@/tools/cp/cp-input.js';
import { CpSchema } from '@/tools/cp/cp-schema.js';

/** Tool specification for the `cp` tool. */
export class CpTool extends CatalogTool<CpInput> {
  public constructor() {
    super(new CpSchema(), new CpHandler());
  }
}
