import type { BackgroundRequest } from '../background-request.js';
import type { BackgroundResult } from '../background-result.js';
import { Digits } from '@/core/support/numbers/digits.js';
import type { Manager as JobManager } from '../../jobs/manager/manager.js';
import type { Status as JobStatus } from '../../jobs/persistence/status.js';
import type { RenderedResult } from '../../contracts/rendered-result.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Starts background jobs and renders their immediate job-handle response. */
export class JobBackgroundRunner {
  private readonly dependencies: Ro<JobBackgroundRunnerDependencies>;

  private readonly jsonSpacing: number = Digits.two;

  public constructor(dependencies: Ro<JobBackgroundRunnerDependencies>) {
    this.dependencies = dependencies;
  }

  public async start(request: Ro<BackgroundRequest>): Promise<BackgroundResult> {
    const status: JobStatus = await this.dependencies.jobs.start(
      request.tool,
      request.run,
      request.owner,
    );
    return {
      rendered: this.renderedHandle(status),
      status,
    };
  }

  private renderedHandle(status: Ro<JobStatus>): RenderedResult {
    return {
      content: JSON.stringify(
        {
          jobId: status.id,
          state: status.state,
          statusPath: status.statusPath,
          tool: status.tool,
        },
        null,
        this.jsonSpacing,
      ),
      metadata: {
        background: true,
        jobId: status.id,
        ok: true,
        statusPath: status.statusPath,
      },
    };
  }
}

/** Collaborators required by the job-backed background runner. */
interface JobBackgroundRunnerDependencies {
  readonly jobs: Ro<JobManager>;
}
