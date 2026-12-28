import type { CurlHttpJob } from './curl-http-job.js';
import type { CurlHttpResult } from './curl-http-result.js';
import type { CurlHttpStatusChecker } from './curl-http-status-checker.js';
import type { CurlPerformSetup } from './curl-perform-setup.js';
import type { CurlRedirectFollower } from './curl-redirect-follower.js';
import type { CurlResponseDeliverer } from './curl-response-deliverer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { TEN } from '@/core/support/numbers/ten.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Performs the redirect loop, status validation, and response delivery. */
export class CurlRequester {
  private readonly dependencies: Ro<CurlRequesterDependencies>;

  public constructor(dependencies: Ro<CurlRequesterDependencies>) {
    this.dependencies = dependencies;
  }

  private static jobFor(setup: Ro<CurlPerformSetup>): CurlHttpJob {
    return {
      body: setup.prepared.body,
      errors: setup.errors,
      followRedirects: setup.input.followRedirects ?? true,
      headers: setup.prepared.headers,
      maxRedirects: setup.input.maxRedirects ?? TEN,
      method: setup.prepared.method,
      signal: setup.signal,
      url: setup.url,
    };
  }

  public async perform(ctx: Ro<RunContext>, setup: Ro<CurlPerformSetup>): Promise<ToolResult> {
    if (ctx.signal.aborted) {
      throw new FsError('HTTP request aborted.', 'interrupted');
    }
    const job: CurlHttpJob = CurlRequester.jobFor(setup);
    const result: CurlHttpResult = await this.dependencies.follower.follow(ctx, job);
    await this.dependencies.status.validate(
      result,
      setup.input,
      setup.errors,
    );
    return await this.dependencies.deliverer.deliver(ctx, {
      errors: setup.errors,
      finalUrl: result.finalUrl,
      input: setup.input,
      method: setup.prepared.method,
      response: result.response,
    });
  }
}

/** Collaborators used by the curl request performer. */
interface CurlRequesterDependencies {
  readonly deliverer: Ro<CurlResponseDeliverer>;
  readonly follower: Ro<CurlRedirectFollower>;
  readonly status: Ro<CurlHttpStatusChecker>;
}
