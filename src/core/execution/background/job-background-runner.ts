import type { BackgroundRequest } from '../background-request.js';
import type { BackgroundResult } from '../background-result.js';
import type { BackgroundRunner } from '../background-runner.js';
import type { JobBackgroundRunnerDependencies } from './job-background-runner-dependencies.js';
import type { JobStatus } from '../../jobs/job-status.js';
import type { RenderedResult } from '../../contracts/rendered-result.js';
import type { Ro } from '../../support/readonly/ro.js';
import { TWO } from '../../support/numbers/two.js';

/** Starts background jobs and renders their immediate job-handle response. */
export class JobBackgroundRunner implements BackgroundRunner {
  private readonly dependencies: Ro<JobBackgroundRunnerDependencies>;

  private readonly jsonSpacing: number = TWO;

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
