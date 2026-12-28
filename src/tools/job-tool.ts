import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { JobHandler } from '@/tools/job/job-handler.js';
import type { JobInput } from '@/tools/job/job-input.js';
import { JobSchema } from '@/tools/job/job-schema.js';

/** Tool specification for the `job` tool. */
export class JobTool extends CatalogTool<JobInput> {
  public constructor() {
    super(new JobSchema(), new JobHandler());
  }
}
