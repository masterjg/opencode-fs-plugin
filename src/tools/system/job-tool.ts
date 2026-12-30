import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as JobHandler } from '@/tools/system/job/handler.js';
import type { Input as JobInput } from '@/tools/system/job/input.js';
import { Schema as JobSchema } from '@/tools/system/job/schema.js';

/**
 * Tool specification for the `job` tool.
 */
export class JobTool extends CatalogTool<JobInput> {
  public constructor() {
    super(new JobSchema(), new JobHandler());
  }
}
