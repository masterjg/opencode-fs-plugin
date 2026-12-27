import type { CurlDeliverer } from './curl-deliverer.js';
import type { CurlHttpJob } from './curl-http-job.js';
import type { CurlHttpRequester } from './curl-http-requester.js';
import type { CurlHttpResult } from './curl-http-result.js';
import type { CurlPerformSetup } from './curl-perform-setup.js';
import type { CurlRequestPerformer } from './curl-request-performer.js';
import type { CurlStatusValidator } from './curl-status-validator.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { TEN } from '@/core/support/numbers/ten.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Performs the redirect loop, status validation, and response delivery. */
export class CurlRequester implements CurlRequestPerformer {
  private readonly deliverer: Ro<CurlDeliverer>;

  private readonly follower: Ro<CurlHttpRequester>;

  private readonly status: Ro<CurlStatusValidator>;

  public constructor(
    follower: Ro<CurlHttpRequester>,
    status: Ro<CurlStatusValidator>,
    deliverer: Ro<CurlDeliverer>,
  ) {
    this.follower = follower;
    this.status = status;
    this.deliverer = deliverer;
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
    const result: CurlHttpResult = await this.follower.follow(ctx, job);
    await this.status.validate(
      result,
      setup.input,
      setup.errors,
    );
    return await this.deliverer.deliver(ctx, {
      errors: setup.errors,
      finalUrl: result.finalUrl,
      input: setup.input,
      method: setup.prepared.method,
      response: result.response,
    });
  }
}
