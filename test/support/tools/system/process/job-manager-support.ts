import type { Manager as JobManager } from '@/core/jobs/manager/manager.js';
import type { Status as JobStatus } from '@/core/jobs/persistence/status.js';
import type { Wait as JobWait } from '@/core/jobs/waiting/wait.js';
import type { Ro } from '@/core/readonly/ro.js';

const DEFAULT_STARTED_AT = 0;

interface JobManagerControls {
  readonly cancel?: JobStatus;
  readonly list?: readonly JobStatus[];
  readonly status?: JobStatus;
  readonly wait?: JobWait;
}

interface JobManagerFixture {
  readonly manager: JobManager;
  readonly records: string[];
}

const RUNNING_START_TIME = 0;

const runningStatus = (): JobStatus => ({
  id: 'job_one',
  startedAt: RUNNING_START_TIME,
  state: 'running',
  statusPath: '/tmp/job_one.json',
  tool: 'demo',
});

const defaultStatus = (): JobStatus => ({
  id: 'job_default',
  startedAt: DEFAULT_STARTED_AT,
  state: 'completed',
  statusPath: '/tmp/job_default.json',
  tool: 'demo',
});

class RecordingJobManager implements JobManager {
  public readonly records: string[] = [];

  private readonly controls: Ro<JobManagerControls>;

  private readonly currentStatus: JobStatus;

  public constructor(controls: Ro<JobManagerControls>) {
    this.controls = controls;
    this.currentStatus = controls.status ?? defaultStatus();
  }

  public cancel(id: string, owner?: string): JobStatus {
    this.records.push(`cancel:${id}:${owner ?? ''}`);
    return this.controls.cancel ?? this.currentStatus;
  }

  public async dispose(): Promise<void> {
    this.records.push('dispose');
    await Promise.resolve();
  }

  public list(owner?: string): JobStatus[] {
    this.records.push(`list:${owner ?? ''}`);
    return [...this.controls.list ?? []];
  }

  public async start(tool: string): Promise<JobStatus> {
    this.records.push(`start:${tool}`);
    return await Promise.resolve(this.currentStatus);
  }

  public status(id: string, owner?: string): JobStatus {
    this.records.push(`status:${id}:${owner ?? ''}`);
    return this.controls.status ?? this.currentStatus;
  }

  public async wait(id: string, timeoutMs: number, owner?: string): Promise<JobWait> {
    this.records.push(`wait:${id}:${String(timeoutMs)}:${owner ?? ''}`);
    return await Promise.resolve(this.controls.wait ?? {
      status: this.currentStatus,
      timedOut: false,
    });
  }
}

const create = function create(controls: Ro<JobManagerControls> = {}): JobManagerFixture {
  const manager: RecordingJobManager = new RecordingJobManager(controls);
  return {
    manager,
    records: manager.records,
  };
};

/** Shared recording job-manager fixture for job tool tests. */
export const jobManagerSupport = {
  create,
  defaultStatus,
  runningStatus,
};
