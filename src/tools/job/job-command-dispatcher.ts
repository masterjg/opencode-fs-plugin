import { FsError } from '@/core/support/errors/fs-error.js';
import type { JobDispatcher } from '@/tools/job/job-dispatcher.js';
import type { JobInput } from '@/tools/job/job-input.js';
import { JobJsonResultBuilder } from '@/tools/job/job-json-result-builder.js';
import type { JobManager } from '@/core/jobs/job-manager.js';
import type { JobResultFormatting } from '@/tools/job/job-result-formatting.js';
import type { JobStatus } from '@/core/jobs/job-status.js';
import type { JobWait } from '@/core/jobs/job-wait.js';
import type { RenderedResult } from '@/core/contracts/rendered-result.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const DEFAULT_TIMEOUT_MS = 600000;

interface WaitCall {
  readonly input: Ro<JobInput>;
  readonly jobId: string;
  readonly jobs: Ro<JobManager>;
  readonly owner: string;
}

/** Dispatches job status, wait, cancel, and list commands. */
export class JobCommandDispatcher implements JobDispatcher {
  private readonly results: JobResultFormatting = new JobJsonResultBuilder();

  private readonly zero: number = ZERO;

  public async dispatch(
    jobs: Ro<JobManager>,
    input: Ro<JobInput>,
    owner: string,
  ): Promise<ToolResult> {
    if (input.list ?? false) {
      return this.listResult(
        jobs,
        input,
        owner,
      );
    }
    const jobId: string = this.jobIdOf(input);
    if (input.cancel ?? false) {
      return this.cancelResult(
        jobs,
        input,
        jobId,
        owner,
      );
    }
    return await this.waitOrStatusResult(
      jobs,
      input,
      jobId,
      owner,
    );
  }

  private cancelResult(
    jobs: Ro<JobManager>,
    input: Ro<JobInput>,
    jobId: string,
    owner: string,
  ): ToolResult {
    if (input.wait ?? false) {
      throw new FsError('cancel and wait are mutually exclusive.', 'invalid');
    }
    return this.statusResult(
      jobs.cancel(jobId, owner),
      true,
    );
  }

  private jobIdOf(input: Ro<JobInput>): string {
    const jobId: string | undefined = input.id;
    if (typeof jobId === 'undefined' || jobId.length === this.zero) {
      throw new FsError('job requires id or list.', 'invalid');
    }
    return jobId;
  }

  private async jobWaitResult(call: Ro<WaitCall>): Promise<ToolResult> {
    const waited: JobWait = await call.jobs.wait(
      call.jobId,
      call.input.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      call.owner,
    );
    const result: RenderedResult | undefined = waited.result;
    if (typeof result === 'undefined') {
      return this.statusResult(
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

  private listResult(jobs: Ro<JobManager>, input: Ro<JobInput>, owner: string): ToolResult {
    if (typeof input.id !== 'undefined' || (input.wait ?? false) || (input.cancel ?? false)) {
      throw new FsError('list cannot be combined with id, wait, or cancel.', 'invalid');
    }
    return this.results.json(
      { jobs: jobs.list(owner) },
      { ok: true },
    );
  }

  private statusResult(
    status: JobStatus,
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

  private async waitOrStatusResult(
    jobs: Ro<JobManager>,
    input: Ro<JobInput>,
    jobId: string,
    owner: string,
  ): Promise<ToolResult> {
    if (input.wait ?? false) {
      return await this.jobWaitResult({
        input,
        jobId,
        jobs,
        owner,
      });
    }
    return this.statusResult(
      jobs.status(jobId, owner),
      true,
    );
  }
}
