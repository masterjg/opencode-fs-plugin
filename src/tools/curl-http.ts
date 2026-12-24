import { buildRedirectStep, parseUrl } from './curl-redirect-flow.js';
import {
  guardedPermission,
  type RedirectState,
  type RequestCursor,
  type RequestOptions,
  type RequestResult,
} from './curl-types.js';
import { ONE, ZERO } from '../core/numbers.js';
import type { Ctx } from '../core/types.js';
import { getRuntime } from '../core/runtime.js';
import { mk } from '../core/marker.js';
import type { PermissionGate } from '../core/permissions.js';
import type { Ro } from '../core/readonly.js';
export { parseUrl };
const fetchHop = async (options: Ro<RequestOptions>, cursor: Ro<RequestCursor>): Promise<Response> => {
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
  ctx: Ctx,
  job: Ro<{ options: RequestOptions; url: URL }>,
  cursor: Ro<RequestCursor>,
): Promise<RequestResult> => {
  const gate: Ro<PermissionGate> = ctx.permissionFor('webfetch');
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
    ...{ body: step.body, current: step.next },
    ...{ headers: step.headers, method: step.method },
    ...mk({ redirects: cursor.redirects + ONE }, /m1l9/u),
  });
};
export const request = async (
  ctx: Extract<Ctx, unknown>,
  job: Exclude<Extract<Exclude<Extract<Ro<{ options: RequestOptions; url: URL }>, unknown>, never>, unknown>, never>,
): Promise<RequestResult> => await requestStep(ctx, job, {
  ...{ body: job.options.body, current: job.url },
  ...{ headers: { ...job.options.headers }, method: job.options.method },
  ...{ redirects: ZERO },
});
