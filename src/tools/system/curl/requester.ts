import type { Job as CurlHttpJob } from './http/job.js';
import type { Result as CurlHttpResult } from './http/result.js';
import type { StatusChecker as CurlHttpStatusChecker } from './http/status-checker.js';
import type { PerformSetup as CurlPerformSetup } from './transfer/perform-setup.js';
import type { Follower as CurlRedirectFollower } from './redirect/follower.js';
import type { Deliverer as CurlResponseDeliverer } from './response/deliverer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { Values } from '@/core/support/numbers/values.js';

/** Performs the redirect loop, status validation, and response delivery. */
export class Requester {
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
      maxRedirects: setup.input.maxRedirects ?? Values.ten,
      method: setup.prepared.method,
      signal: setup.signal,
      url: setup.url,
    };
  }

  public async perform(ctx: Ro<RunContext>, setup: Ro<CurlPerformSetup>): Promise<ToolResult> {
    if (ctx.signal.aborted) {
      throw new FsError('HTTP request aborted.', 'interrupted');
    }
    const job: CurlHttpJob = Requester.jobFor(setup);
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
