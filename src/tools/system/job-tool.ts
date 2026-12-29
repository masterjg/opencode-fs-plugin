import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { JobHandler } from '@/tools/system/job/handler.js';
import type { JobInput } from '@/tools/system/job/input.js';
import { JobSchema } from '@/tools/system/job/schema.js';

/** Tool specification for the `job` tool. */
export class JobTool extends CatalogTool<JobInput> {
  public constructor() {
    super(new JobSchema(), new JobHandler());
  }
}
