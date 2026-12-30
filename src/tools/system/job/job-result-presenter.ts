import { JsonResultBuilder as JobJsonResultBuilder } from '@/tools/system/job/json-result-builder.js';
import type { Manager as JobManager } from '@/core/jobs/manager/manager.js';
import type { Status as JobStatus } from '@/core/jobs/persistence/status.js';
import type { Wait as JobWait } from '@/core/jobs/waiting/wait.js';
import type { RenderedResult } from '@/core/contracts/rendered-result.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Formats background job command results as JSON or rendered text.
 */
export class JobResultPresenter {
  private readonly results: JobJsonResultBuilder = new JobJsonResultBuilder();

  /**
   * Builds the job list result.
   *
   * @param jobs The jobs input.
   * @param owner The owner input.
   * @returns The resulting value.
   */
  public list(jobs: Ro<JobManager>, owner: string): ToolResult {
    return this.results.json(
      { jobs: jobs.list(owner) },
      { ok: true },
    );
  }

  /**
   * Builds a job status result.
   *
   * @param status The status input.
   * @param ok The ok input.
   * @param extra The extra input.
   * @returns The resulting value.
   */
  public status(
    status: Ro<JobStatus>,
    ok: boolean,
    extra: Ro<Record<string, unknown>> = {},
  ): ToolResult {
    return this.results.json(
      { ...status, ...extra },
      {
        jobId: status.id,
        ok,
        state: status.state,
        ...extra,
      },
    );
  }

  /**
   * Builds the result of waiting for a job.
   *
   * @param waited The waited input.
   * @returns The resulting value.
   */
  public wait(waited: Ro<JobWait>): ToolResult {
    const result: RenderedResult | undefined = waited.result;
    if (typeof result === 'undefined') {
      return this.status(
        waited.status,
        false,
        { timedOut: waited.timedOut },
      );
    }
    return this.results.text(
      result.content,
      {
        ...result.metadata,
        jobId: waited.status.id,
        state: waited.status.state,
        timedOut: waited.timedOut,
      },
    );
  }
}
