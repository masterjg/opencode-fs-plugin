import type { Resolver as CurlRedirectResolver } from '@/tools/system/curl/redirect/resolver.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Cursor as RedirectCursor } from '@/tools/system/curl/redirect/cursor.js';
import type { Step as RedirectStep } from '@/tools/system/curl/redirect/step.js';
import type { Ro } from '@/core/readonly/ro.js';

const GET_METHOD = 'GET';

const HTTP_SEE_OTHER = 303;

/**
 * Builds redirect request state from policy decisions.
 */
export class Planner {
  private readonly policy: CurlRedirectResolver;

  /**
   * Creates the planner instance.
   *
   * @param policy The policy input.
   */
  public constructor(policy: CurlRedirectResolver) {
    this.policy = policy;
  }

  /**
   * Builds the step for one redirect response.
   *
   * @param cursor The cursor input.
   * @param response The response input.
   * @param next The next input.
   * @returns The resulting value.
   */
  public buildStep(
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
}
