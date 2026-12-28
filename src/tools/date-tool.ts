import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { DateHandler } from '@/tools/date/date-handler.js';
import type { DateInput } from '@/tools/date/date-input.js';
import { DateSchema } from '@/tools/date/date-schema.js';

/** Tool specification for the `date` tool. */
export class DateTool extends CatalogTool<DateInput> {
  public constructor() {
    super(new DateSchema(), new DateHandler());
  }
}
