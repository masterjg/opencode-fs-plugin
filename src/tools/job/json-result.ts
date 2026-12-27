import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { JobResultFactory } from '@/tools/job/job-result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { TWO } from '@/core/support/numbers/two.js';

/** Job result builder producing pretty-printed JSON or raw text results. */
export class JobJsonResultBuilder implements JobResultFactory {
  private readonly results: BufferResultFactory = new BufferResultFactory();

  public json(value: object, metadata: Ro<Record<string, unknown>>): ToolResult {
    return this.results.text(JSON.stringify(
      value,
      null,
      TWO,
    ), metadata);
  }

  public text(content: string, metadata: Ro<Record<string, unknown>>): ToolResult {
    return this.results.text(content, metadata);
  }
}
