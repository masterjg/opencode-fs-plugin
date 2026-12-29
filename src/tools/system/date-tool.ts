import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { DateHandler } from '@/tools/system/date/handler.js';
import type { DateInput } from '@/tools/system/date/input.js';
import { DateSchema } from '@/tools/system/date/schema.js';

/** Tool specification for the `date` tool. */
export class DateTool extends CatalogTool<DateInput> {
  public constructor() {
    super(new DateSchema(), new DateHandler());
  }
}
