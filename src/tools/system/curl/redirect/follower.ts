import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Job as CurlHttpJob } from '@/tools/system/curl/http/job.js';
import type { Result as CurlHttpResult } from '@/tools/system/curl/http/result.js';
import { PermissionFailure as CurlPermissionFailure } from '@/tools/system/curl/transfer/permission-failure.js';
import type { Resolver as CurlRedirectResolver } from '@/tools/system/curl/redirect/resolver.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Cursor as RedirectCursor } from '@/tools/system/curl/redirect/cursor.js';
import { Planner as RedirectPlanner } from '@/tools/system/curl/redirect/planner.js';
import type { Step as RedirectStep } from '@/tools/system/curl/redirect/step.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

/**
 * Follows HTTP redirects manually with per-hop permission checks.
 */
export class Follower {
  private readonly planner: RedirectPlanner;

  private readonly policy: CurlRedirectResolver;

  /**
   * Creates the follower instance.
   *
   * @param policy The policy input.
   */
  public constructor(policy: CurlRedirectResolver) {
    this.planner = new RedirectPlanner(policy);
    this.policy = policy;
  }

  /**
   * Handles the authorize operation.
   *
   * @param ctx The ctx input.
   * @param url The url input.
   */
  private static async authorize(ctx: Ro<RunContext>, url: string): Promise<void> {
    try {
      await ctx.permissionFor('webfetch').assertTrusted([url]);
    } catch (error: unknown) {
      throw new CurlPermissionFailure(error);
    }
  }

  /**
   * Handles the cancel body operation.
   *
   * @param response The response input.
   */
  private static async cancelBody(response: Ro<Response>): Promise<void> {
    await response.body?.cancel().catch((): undefined => NO_VALUE);
  }

  /**
   * Handles the fetch response operation.
   *
   * @param ctx The ctx input.
   * @param job The job input.
   * @param cursor The cursor input.
   * @returns The resulting value.
   */
  private static async fetchResponse(
    ctx: Ro<RunContext>,
    job: Ro<CurlHttpJob>,
    cursor: Ro<RedirectCursor>,
  ): Promise<Response> {
    try {
      return await ctx.runtime.fetch(cursor.current, {
        headers: { ...cursor.headers },
        method: cursor.method,
        redirect: 'manual',
        signal: job.signal,
        ...typeof cursor.body === 'undefined' ? {} : { body: cursor.body },
      });
    } catch (error: unknown) {
      throw job.errors.map(error);
    }
  }

  /**
   * Handles the follow operation.
   *
   * @param ctx The ctx input.
   * @param job The job input.
   * @returns The resulting value.
   */
  public async follow(ctx: Ro<RunContext>, job: Ro<CurlHttpJob>): Promise<CurlHttpResult> {
    return await this.step(ctx, job, {
      body: job.body,
      current: job.url,
      headers: { ...job.headers },
      method: job.method,
      redirects: CollectionSizes.empty,
    });
  }

  /**
   * Handles the redirect step operation.
   *
   * @param job The job input.
   * @param cursor The cursor input.
   * @param response The response input.
   * @returns The resulting value.
   */
  private async redirectStep(
    job: Ro<CurlHttpJob>,
    cursor: Ro<RedirectCursor>,
    response: Ro<Response>,
  ): Promise<RedirectStep | null> {
    const location: string | null = this.policy.redirectLocation(response);
    if (location === null) {
      return null;
    }
    await Follower.cancelBody(response);
    if (cursor.redirects >= job.maxRedirects) {
      throw new FsError(`Too many redirects (max ${String(job.maxRedirects)}).`, 'io');
    }
    const next: URL = this.policy.nextRedirectUrl(
      location,
      cursor.current,
      job.errors,
    );
    return this.planner.buildStep(
      cursor,
      response,
      next,
    );
  }

  /**
   * Handles the step operation.
   *
   * @param ctx The ctx input.
   * @param job The job input.
   * @param cursor The cursor input.
   * @returns The resulting value.
   */
  private async step(
    ctx: Ro<RunContext>,
    job: Ro<CurlHttpJob>,
    cursor: Ro<RedirectCursor>,
  ): Promise<CurlHttpResult> {
    await Follower.authorize(ctx, cursor.current.toString());
    const response: Response = await Follower.fetchResponse(
      ctx,
      job,
      cursor,
    );
    if (!job.followRedirects) {
      return { finalUrl: cursor.current.toString(), response };
    }
    const next: RedirectStep | null = await this.redirectStep(
      job,
      cursor,
      response,
    );
    if (next === null) {
      return { finalUrl: cursor.current.toString(), response };
    }
    return await this.step(ctx, job, {
      body: next.body,
      current: next.next,
      headers: next.headers,
      method: next.method,
      redirects: cursor.redirects + SequenceIndexes.next,
    });
  }
}
