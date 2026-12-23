import { buildRedirectStep, parseUrl } from './curl-redirect-flow.js';
import {
  guardedPermission,
  type RedirectState,
  type RequestCursor,
  type RequestOptions,
  type RequestResult,
} from './curl-types.js';
import { ONE, ZERO } from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import { getRuntime } from '../core/runtime.js';
import type { PermissionGate } from '../core/permissions.js';
import type { RunContext } from '../core/types.js';

export { parseUrl };

/**
 * Fetches one request hop without following redirects automatically.
 *
 * @param options - Request options.
 * @param cursor - Current hop state.
 * @returns The response.
 */
const fetchHop = async (
  options: DeepReadonly<RequestOptions>,
  cursor: DeepReadonly<RequestCursor>,
): Promise<Response> => {
  const runtime: ReturnType<typeof getRuntime> = getRuntime();
  const response: Promise<Response> = runtime.fetch(cursor.current, {
    headers: cursor.headers,
    method: cursor.method,
    redirect: 'manual',
    signal: options.signal,
    ...typeof cursor.body === 'undefined' ? {} : { body: cursor.body },
  }).catch((error: unknown): never => {
    throw options.mapError(error);
  });
  return await response;
};

const requestStep = async (
  ctx: DeepReadonly<RunContext>,
  job: DeepReadonly<{ options: RequestOptions; url: URL }>,
  cursor: DeepReadonly<RequestCursor>,
): Promise<RequestResult> => {
  const gate: DeepReadonly<PermissionGate> = ctx.permissionFor('webfetch');
  await guardedPermission(async (): Promise<void> => await gate.assertTrusted([cursor.current.toString()]));
  const response: Response = await fetchHop(job.options, cursor);
  if (!job.options.followRedirects) {
    return { finalUrl: cursor.current.toString(), response };
  }
  const step: RedirectState | null = await buildRedirectStep(
    job,
    cursor,
    response,
  );
  if (step === null) {
    return { finalUrl: cursor.current.toString(), response };
  }
  return await requestStep(ctx, job, {
    body: step.body,
    current: step.next,
    headers: step.headers,
    method: step.method,
    redirects: cursor.redirects + ONE,
  });
};

/**
 * Performs one request, following redirects.
 *
 * @param ctx - Run context.
 * @param job - Request URL and options.
 * @returns The final response and URL.
 */
export const request = async (
  ctx: DeepReadonly<RunContext>,
  job: DeepReadonly<{ options: RequestOptions; url: URL }>,
): Promise<RequestResult> => await requestStep(ctx, job, {
  body: job.options.body,
  current: job.url,
  headers: { ...job.options.headers },
  method: job.options.method,
  redirects: ZERO,
});
