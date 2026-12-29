import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Job as CurlHttpJob } from '@/tools/system/curl/http/job.js';
import type { Result as CurlHttpResult } from '@/tools/system/curl/http/result.js';
import { PermissionFailure as CurlPermissionFailure } from '@/tools/system/curl/transfer/permission-failure.js';
import type { Resolver as CurlRedirectResolver } from '@/tools/system/curl/redirect/resolver.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const GET_METHOD = 'GET';

const HTTP_SEE_OTHER = 303;

interface RedirectCursor {
  readonly body: string | undefined;
  readonly current: URL;
  readonly headers: Record<string, string>;
  readonly method: string;
  readonly redirects: number;
}

interface RedirectStep {
  readonly body: string | undefined;
  readonly headers: Record<string, string>;
  readonly method: string;
  readonly next: URL;
}

/** Follows HTTP redirects manually with per-hop permission checks. */
export class Follower {
  private readonly policy: CurlRedirectResolver;

  public constructor(policy: CurlRedirectResolver) {
    this.policy = policy;
  }

  private static async authorize(ctx: Ro<RunContext>, url: string): Promise<void> {
    try {
      await ctx.permissionFor('webfetch').assertTrusted([url]);
    } catch (error: unknown) {
      throw new CurlPermissionFailure(error);
    }
  }

  private static async cancelBody(response: Ro<Response>): Promise<void> {
    await response.body?.cancel().catch((): undefined => NO_VALUE);
  }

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

  public async follow(ctx: Ro<RunContext>, job: Ro<CurlHttpJob>): Promise<CurlHttpResult> {
    return await this.step(ctx, job, {
      body: job.body,
      current: job.url,
      headers: { ...job.headers },
      method: job.method,
      redirects: CollectionSizes.empty,
    });
  }

  private buildStep(
    cursor: Ro<RedirectCursor>,
    response: Ro<Response>,
    next: Ro<URL>,
  ): RedirectStep {
    const method: string = response.status === HTTP_SEE_OTHER ? GET_METHOD : cursor.method;

    const body: string | undefined = response.status === HTTP_SEE_OTHER ? NO_VALUE : cursor.body;

    const headers: Record<string, string> = this.policy.headersForRedirect({
      from: cursor.current,
      hasBody: typeof body !== 'undefined',
      headers: cursor.headers,
      method,
      to: next,
    });

    const rewritten: { readonly body: string | undefined; readonly method: string } = this.policy.rewriteAfterPolicy(
      response.status,
      method,
      body,
    );
    return {
      body: rewritten.body,
      headers,
      method: rewritten.method,
      next,
    };
  }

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
    return this.buildStep(
      cursor,
      response,
      next,
    );
  }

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
