import { Digits } from '@/core/support/numbers/digits.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { Input as JobInput } from '@/tools/system/job/input.js';
import { JsonResultBuilder as JobJsonResultBuilder } from '@/tools/system/job/json-result-builder.js';
import type { Manager as JobManager } from '@/core/jobs/manager/manager.js';
import type { Status as JobStatus } from '@/core/jobs/persistence/status.js';
import type { Wait as JobWait } from '@/core/jobs/waiting/wait.js';
import type { RenderedResult } from '@/core/contracts/rendered-result.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const DEFAULT_TIMEOUT_MS = 600000;

interface WaitCall {
  readonly input: Ro<JobInput>;
  readonly jobId: string;
  readonly jobs: Ro<JobManager>;
  readonly owner: string;
}

/** Dispatches job status, wait, cancel, and list commands. */
export class CommandDispatcher {
  private readonly results: JobJsonResultBuilder = new JobJsonResultBuilder();

  private readonly zero: number = Digits.zero;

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
