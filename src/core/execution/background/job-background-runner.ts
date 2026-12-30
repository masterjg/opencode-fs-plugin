import type { BackgroundRequest } from '@/core/execution/background-request.js';
import type { BackgroundResult } from '@/core/execution/background-result.js';
import type { Manager as JobManager } from '@/core/jobs/manager/manager.js';
import type { Status as JobStatus } from '@/core/jobs/persistence/status.js';
import type { RenderedResult } from '@/core/contracts/rendered-result.js';
import type { Ro } from '@/core/readonly/ro.js';

const JSON_INDENT_SPACES = 2;

/**
 * Starts background jobs and renders their immediate job-handle response.
 */
export class JobBackgroundRunner {
  private readonly dependencies: Ro<JobBackgroundRunnerDependencies>;

  private readonly jsonSpacing: number = JSON_INDENT_SPACES;

  /**
   * Creates the job background runner instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<JobBackgroundRunnerDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Starts the configured value.
   *
   * @param request The request input.
   * @returns The resulting value.
   */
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

  /**
   * Handles the rendered handle operation.
   *
   * @param status The status input.
   * @returns The resulting value.
   */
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

/**
 * Collaborators required by the job-backed background runner.
 */
interface JobBackgroundRunnerDependencies {
  readonly jobs: Ro<JobManager>;
}
