import { assertHttpStatus, writeChunkFully } from './curl-io.js';
import {
  DEFAULT_TIMEOUT_MS,
  type ErrorMapper,
  type Input,
  inputSchema,
  type PreparedRequest,
  type RequestOptions,
  type RequestResult,
} from './curl-types.js';
import {
  errorMapper,
  headersForRedirect,
  prepareRequest,
  requestOptions,
} from './curl-request.js';
import { parseUrl, request } from './curl-http.js';
import type {
  RunContext,
  ToolResult,
  ToolSpec,
} from '../core/types.js';
import type { DeepReadonly } from '../core/readonly.js';
import { deliver } from './curl-deliver.js';
import { FsError } from '../core/errors.js';

export { headersForRedirect, writeChunkFully };

interface TimeoutGuard {
  readonly controller: AbortController;
  readonly isTimedOut: () => boolean;
  readonly stop: () => void;
}

interface RequestRun {
  readonly controller: AbortController;
  readonly input: Input;
  readonly mapError: ErrorMapper;
  readonly prepared: PreparedRequest;
  readonly url: URL;
}

/**
 * Starts the request timeout and abort forwarding.
 *
 * @param ctx - Run context.
 * @param timeoutMs - Timeout in milliseconds.
 * @returns The timeout guard.
 */
const startTimeout = (
  ctx: DeepReadonly<RunContext>,
  timeoutMs: number,
): TimeoutGuard => {
  const controller: AbortController = new AbortController();
  let timedOut: boolean = false;
  const timer: NodeJS.Timeout = setTimeout((): void => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const forwardAbort: () => void = (): void => {
    controller.abort();
  };
  ctx.signal.addEventListener(
    'abort',
    forwardAbort,
    { once: true },
  );
  return {
    controller,
    isTimedOut: (): boolean => timedOut,
    stop: (): void => {
      clearTimeout(timer);
      ctx.signal.removeEventListener('abort', forwardAbort);
    },
  };
};

const createErrorMapper = (timeout: DeepReadonly<TimeoutGuard>, timeoutMs: number): ErrorMapper => errorMapper({
  controller: timeout.controller,
  isTimedOut: timeout.isTimedOut,
  timeoutMs,
});

const requestOptionsFor = (run: DeepReadonly<RequestRun>): RequestOptions => requestOptions({
  body: run.prepared.body,
  controller: run.controller,
  headers: run.prepared.headers,
  input: run.input,
  mapError: run.mapError,
  method: run.prepared.method,
});

const performRequest = async (
  ctx: DeepReadonly<RunContext>,
  run: DeepReadonly<RequestRun>,
): Promise<ToolResult> => {
  if (ctx.signal.aborted) {
    throw new FsError('HTTP request aborted.', 'interrupted');
  }
  const options: RequestOptions = requestOptionsFor(run);
  const { response, finalUrl }: RequestResult = await request(ctx, { options, url: run.url });
  await assertHttpStatus({
    finalUrl,
    input: run.input,
    mapError: run.mapError,
    response,
  });
  return await deliver({
    ctx,
    finalUrl,
    input: run.input,
    mapError: run.mapError,
    method: run.prepared.method,
    response,
  });
};

/**
 * Performs one HTTP(S) request and delivers the response as a file or body.
 *
 * @param ctx - Run context.
 * @param input - Tool input.
 * @returns The tool result.
 */
const runCurl = async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => {
  const url: URL = parseUrl(input.url);
  const prepared: PreparedRequest = prepareRequest(input);
  const timeoutMs: number = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timeout: TimeoutGuard = startTimeout(ctx, timeoutMs);
  const mapError: ErrorMapper = createErrorMapper(timeout, timeoutMs);
  const run: RequestRun = {
    controller: timeout.controller,
    input,
    mapError,
    prepared,
    url,
  };
  try {
    return await performRequest(ctx, run);
  } catch (error: unknown) {
    throw mapError(error);
  } finally {
    timeout.stop();
  }
};
export const curlTool: ToolSpec<Input> = {
  description: [
    'Make an HTTP(S) request and either return the body or stream it to a file (`output`). Uses structured',
    'options, not curl CLI flags. Supports methods, headers, a text or JSON body, redirects, timeouts,',
    '`maxBytes`, and `checksum` verification. Usable as a `pipe` source.',
  ].join(' '),
  mutates: true,
  name: 'curl',
  pipeable: 'source',
  run: runCurl,
  schema: inputSchema,
};
