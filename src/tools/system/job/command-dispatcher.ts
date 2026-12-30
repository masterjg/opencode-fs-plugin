import { CollectionSizes } from '@/core/collection-sizes.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Input as JobInput } from '@/tools/system/job/input.js';
import type { Manager as JobManager } from '@/core/jobs/manager/manager.js';
import { JobResultPresenter } from '@/tools/system/job/job-result-presenter.js';
import type { Wait as JobWait } from '@/core/jobs/waiting/wait.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const DEFAULT_TIMEOUT_MS = 600000;

interface WaitCall {
  readonly input: Ro<JobInput>;
  readonly jobId: string;
  readonly jobs: Ro<JobManager>;
  readonly owner: string;
}

/**
 * Dispatches job status, wait, cancel, and list commands.
 */
export class CommandDispatcher {
  private readonly presenter: JobResultPresenter = new JobResultPresenter();

  /**
   * Handles the job id of operation.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  private static jobIdOf(input: Ro<JobInput>): string {
    const jobId: string | undefined = input.id;
    if (typeof jobId === 'undefined' || jobId.length === CollectionSizes.empty) {
      throw new FsError('job requires id or list.', 'invalid');
    }
    return jobId;
  }

  /**
   * Handles the dispatch operation.
   *
   * @param jobs The jobs input.
   * @param input The input argument.
   * @param owner The owner input.
   * @returns The resulting value.
   */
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
    const jobId: string = CommandDispatcher.jobIdOf(input);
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

  /**
   * Handles the cancel result operation.
   *
   * @param jobs The jobs input.
   * @param input The input argument.
   * @param jobId The job id input.
   * @param owner The owner input.
   * @returns The resulting value.
   */
  private cancelResult(
    jobs: Ro<JobManager>,
    input: Ro<JobInput>,
    jobId: string,
    owner: string,
  ): ToolResult {
    if (input.wait ?? false) {
      throw new FsError('cancel and wait are mutually exclusive.', 'invalid');
    }
    return this.presenter.status(
      jobs.cancel(jobId, owner),
      true,
    );
  }

  /**
   * Handles the job wait result operation.
   *
   * @param call The call input.
   * @returns The resulting value.
   */
  private async jobWaitResult(call: Ro<WaitCall>): Promise<ToolResult> {
    const waited: JobWait = await call.jobs.wait(
      call.jobId,
      call.input.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      call.owner,
    );
    return this.presenter.wait(waited);
  }

  /**
   * Handles the list result operation.
   *
   * @param jobs The jobs input.
   * @param input The input argument.
   * @param owner The owner input.
   * @returns The resulting value.
   */
  private listResult(jobs: Ro<JobManager>, input: Ro<JobInput>, owner: string): ToolResult {
    if (typeof input.id !== 'undefined' || (input.wait ?? false) || (input.cancel ?? false)) {
      throw new FsError('list cannot be combined with id, wait, or cancel.', 'invalid');
    }
    return this.presenter.list(jobs, owner);
  }

  /**
   * Handles the wait or status result operation.
   *
   * @param jobs The jobs input.
   * @param input The input argument.
   * @param jobId The job id input.
   * @param owner The owner input.
   * @returns The resulting value.
   */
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
    return this.presenter.status(
      jobs.status(jobId, owner),
      true,
    );
  }
}
