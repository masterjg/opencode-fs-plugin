import * as path from 'node:path';
import {
  type Algorithm,
  type BodyReader,
  type Checksum,
  type Collected,
  DEFAULT_TIMEOUT_MS,
  type Delivery,
  type Downloaded,
  type ErrorMapper,
  guardedPermission,
  type Input,
  inputSchema,
  type Metadata,
  type PreparedRequest,
  type RedirectState,
  type RequestCursor,
  type RequestOptions,
  type RequestResult,
} from './curl-types.js';
import {
  assertHttpStatus,
  collectBody,
  download,
  writeChunkFully,
} from './curl-io.js';
import {
  errorMapper,
  headersForRedirect,
  prepareRequest,
  redirectLocation,
  type RedirectStep,
  requestOptions,
  responseMetadata,
  rewriteAfterPolicy,
} from './curl-request.js';
import { groupText, matchGroups } from '../core/regex-groups.js';
import {
  NUMBER_303,
  ONE,
  ZERO,
} from '../core/numbers.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { getRuntime } from '../core/runtime.js';
import { NO_VALUE } from '../core/absent.js';
import type { PermissionGate } from '../core/permissions.js';
import type { ResolvedTarget } from '../core/sandbox.js';

export { headersForRedirect, writeChunkFully };

/** @param value - @returns */
const parseUrl = (value: string): URL => {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new FsError(`Invalid URL: "${value}".`, 'invalid');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new FsError(`Unsupported URL scheme "${url.protocol}" (only http and https).`, 'unsupported');
  }
  return url;
};

/** @param location - @param current - @param mapError - @returns */
const nextRedirectUrl = (location: string, current: DeepReadonly<URL>, mapError: ErrorMapper): URL => {
  const next: URL | null = URL.parse(location, current.href);
  if (next === null) {
    throw mapError(new TypeError(`Invalid URL: ${location}`));
  }
  return parseUrl(next.toString());
};

/** Applies one redirect hop, or returns null when the response is final. @param step - @returns */
const redirectStep = async (step: DeepReadonly<RedirectStep>): Promise<RedirectState | null> => {
  const {
    hop: {
      response,
      current,
      redirects,
      options,
    },
    outgoing: {
      method: initialMethod,
      body: initialBody,
      headers: initialHeaders,
    },
  }: RedirectStep = step;
  const location: string | null = redirectLocation(response);
  if (location === null) {
    return null;
  }
  await response.body?.cancel().catch((): undefined => NO_VALUE);
  if (redirects >= options.maxRedirects) {
    throw new FsError(`Too many redirects (max ${String(options.maxRedirects)}).`, 'io');
  }
  const next: URL = nextRedirectUrl(
    location,
    current,
    options.mapError,
  );

  // A 303 becomes a bodyless GET before the policy; 301/302 rewrite POST after.
  let method: string = response.status === NUMBER_303 ? 'GET' : initialMethod;
  let body: string | undefined = response.status === NUMBER_303 ? NO_VALUE : initialBody;
  const headers: Record<string, string> = headersForRedirect(
    initialHeaders,
    current,
    next,
    method,
    typeof body !== 'undefined',
  );
  ({ body, method } = rewriteAfterPolicy(
    response.status,
    method,
    body,
  ));
  return {
    body,
    headers,
    method,
    next,
  };
};

/** Performs one request hop and recurses on redirects. @param ctx - Run context. @param job - Request URL and options. @param cursor - Method, body, headers and redirect count for this hop. @returns The final response and URL. */
const fetchHop = async (
  options: DeepReadonly<RequestOptions>,
  cursor: DeepReadonly<RequestCursor>,
): Promise<Response> =>
  await getRuntime()
    .fetch(cursor.current, {
      headers: cursor.headers,
      method: cursor.method,
      redirect: 'manual',
      signal: options.signal,
      ...typeof cursor.body === 'undefined' ? {} : { body: cursor.body },
    })
    .catch((error: unknown): never => {
      throw options.mapError(error);
    });

const requestStep = async (
  ctx: DeepReadonly<RunContext>,
  job: DeepReadonly<{ options: RequestOptions; url: URL }>,
  cursor: DeepReadonly<RequestCursor>,
): Promise<RequestResult> => {
  const { options } = job;
  const gate: DeepReadonly<PermissionGate> = ctx.permissionFor('webfetch');
  await guardedPermission(async (): Promise<void> => await gate.assertTrusted([cursor.current.toString()]));
  const response: Response = await fetchHop(options, cursor);
  if (!options.followRedirects) {
    return { finalUrl: cursor.current.toString(), response };
  }
  const step: RedirectState | null = await redirectStep({
    hop: {
      current: cursor.current,
      options,
      redirects: cursor.redirects,
      response,
    },
    outgoing: {
      body: cursor.body,
      headers: { ...cursor.headers },
      method: cursor.method,
    },
  });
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

/** @param ctx - @param job - @returns */
const request = async (
  ctx: DeepReadonly<RunContext>,
  job: DeepReadonly<{ options: RequestOptions; url: URL }>,
): Promise<RequestResult> =>
  await requestStep(ctx, job, {
    body: job.options.body,
    current: job.url,
    headers: { ...job.options.headers },
    method: job.options.method,
    redirects: ZERO,
  });

/** @param value - @returns */
const checksumAlgorithm = (value: string | undefined): Algorithm => {
  if (value === 'md5' || value === 'sha1' || value === 'sha256' || value === 'sha512') {
    return value;
  }
  return 'sha256';
};
const parseChecksum = (value: string): Checksum => {
  const match: RegExpExecArray | null = (/^(?:(?<algorithm>md5|sha1|sha256|sha512):)?(?<digest>[0-9a-fA-F]+)$/u).exec(
    value.trim(),
  );
  if (match === null) {
    throw new FsError(`Invalid checksum: "${value}" (use <algorithm>:<hex>).`, 'invalid');
  }
  const groups: Record<string, string> = matchGroups(match);
  return { algorithm: checksumAlgorithm(groups.algorithm), digest: groupText(
    groups,
    'digest',
    '',
  ).toLowerCase() };
};

/** Delivers the response as a file or collected body. @param delivery - Delivery context. @returns The tool result. */
const deliver = async ({
  ctx,
  response,
  input,
  finalUrl,
  method,
  mapError,
}: DeepReadonly<Readonly<Delivery>>): Promise<ToolResult> => {
  const metadata: Metadata = responseMetadata(
    response,
    finalUrl,
    method,
    input.output ?? null,
  );
  const checksum: Checksum | undefined
    = typeof input.checksum === 'undefined' ? NO_VALUE : parseChecksum(input.checksum);
  const reader: BodyReader = {
    mapError,
    maxBytes: input.maxBytes,
    response,
  };
  if (typeof input.output === 'undefined') {
    const collected: Collected = await collectBody(reader, checksum);
    return {
      exitCode: ZERO,
      metadata: {
        ...metadata,
        bytes: collected.body.length,
        checksum: collected.checksum,
        sha256: collected.sha256,
      },
      stdout: collected.body,
    };
  }
  const target: ResolvedTarget = await ctx.sandbox.resolveForCreate(input.output);
  await guardedPermission(
    async (): Promise<void> => await ctx.permission.assert([{ boundary: path.dirname(target.full), target }]),
  );
  const downloaded: Downloaded = await download({
    checksum,
    full: target.full,
    reader,
  });
  return textResult(`Downloaded ${String(downloaded.bytes)} bytes to ${input.output}\n`, {
    ...metadata,
    bytes: downloaded.bytes,
    checksum: downloaded.checksum,
    sha256: downloaded.sha256,
  });
};

/** Performs one HTTP(S) request and delivers the response as a file or body. @param ctx - @param input - @returns */
const runCurl = async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => {
  const url: URL = parseUrl(input.url);
  const {
    method,
    headers,
    body,
  }: PreparedRequest = prepareRequest(input);
  const timeoutMs: number = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller: AbortController = new AbortController();
  let timedOut: boolean = false;
  const timer: NodeJS.Timeout = setTimeout((): void => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  /** Aborts the request when the caller cancels. */
  const forwardAbort: () => void = (): void => {
    controller.abort();
  };
  ctx.signal.addEventListener(
    'abort',
    forwardAbort,
    { once: true },
  );
  const mapError: ErrorMapper = errorMapper({
    controller,
    isTimedOut: (): boolean => timedOut,
    timeoutMs,
  });
  try {
    if (ctx.signal.aborted) {
      throw new FsError('HTTP request aborted.', 'interrupted');
    }
    const options: RequestOptions = requestOptions({
      body,
      controller,
      headers,
      input,
      mapError,
      method,
    });
    const { response, finalUrl }: RequestResult = await request(ctx, { options, url });
    await assertHttpStatus({
      finalUrl,
      input,
      mapError,
      response,
    });
    return await deliver({
      ctx,
      finalUrl,
      input,
      mapError,
      method,
      response,
    });
  } catch (error: unknown) {
    throw mapError(error);
  } finally {
    clearTimeout(timer);
    ctx.signal.removeEventListener('abort', forwardAbort);
  }
};
export const curlTool: ToolSpec<Input> = {
  description:
    'Make an HTTP(S) request and either return the body or stream it to a file (`output`). Uses structured options, not curl CLI flags. Supports methods, headers, a text or JSON body, redirects, timeouts, `maxBytes`, and `checksum` verification. Usable as a `pipe` source.',
  mutates: true,
  name: 'curl',
  pipeable: 'source',
  run: runCurl,
  schema: inputSchema,
};
