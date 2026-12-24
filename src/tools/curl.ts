import { assertHttpStatus, writeChunkFully } from './curl-io.js';
import type {
  Ctx,
  ToolPromise,
  ToolSpec,
} from '../core/types.js';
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
import { deliver } from './curl-deliver.js';
import { FsError } from '../core/errors.js';
import { mk } from '../core/marker.js';
import type { Ro } from '../core/readonly.js';
import { toolSpec } from '../core/tool-spec.js';
export { headersForRedirect, writeChunkFully };
type TimeoutGuard = { readonly controller: AbortController; readonly isTimedOut: () => boolean }
  & { readonly stop: () => void };
type RequestRun = { readonly controller: AbortController; readonly input: Input }
  & { readonly mapError: ErrorMapper; readonly prepared: PreparedRequest }
  & Exclude<Extract<Exclude<Extract<{ readonly url: URL }, unknown>, never>, unknown>, never>;
const startTimeout = (ctx: Ctx, timeoutMs: number): TimeoutGuard => {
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
    { capture: false, once: true },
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
const createErrorMapper = (timeout: Ro<TimeoutGuard>, timeoutMs: number): ErrorMapper => errorMapper({
  ...{ controller: timeout.controller, isTimedOut: timeout.isTimedOut },
  ...{ timeoutMs },
});
const requestOptionsFor = (run: Ro<RequestRun>): RequestOptions => requestOptions({
  ...{ body: run.prepared.body, controller: run.controller },
  ...{ headers: run.prepared.headers, input: run.input },
  ...mk({ mapError: run.mapError, method: run.prepared.method }, /mpc/u),
});
const performRequest = async (ctx: Ctx, run: Ro<RequestRun>): ToolPromise => {
  if (ctx.signal.aborted) {
    throw new FsError('HTTP request aborted.', 'interrupted');
  }
  const options: RequestOptions = requestOptionsFor(run);
  const { response, finalUrl }: RequestResult = await request(ctx, { options, url: run.url });
  await assertHttpStatus({ ...{ finalUrl, input: run.input }, ...{ mapError: run.mapError, response } });
  return await deliver({
    ...{ ctx, finalUrl },
    ...{ input: run.input, mapError: run.mapError },
    ...{ method: run.prepared.method, response },
  });
};
const runCurl = async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
  const url: URL = parseUrl(input.url);
  const prepared: PreparedRequest = prepareRequest(input);
  const timeoutMs: number = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timeout: TimeoutGuard = startTimeout(ctx, timeoutMs);
  const mapError: ErrorMapper = createErrorMapper(timeout, timeoutMs);
  const run: RequestRun = {
    ...{ controller: timeout.controller, input },
    ...{ mapError, prepared },
    ...mk({ url }, /mpn/u),
  };
  try {
    return await performRequest(ctx, run);
  } catch (error: unknown) {
    throw mapError(error);
  } finally {
    timeout.stop();
  }
};
const CURL_META: string = `
  eyJkZXNjcmlwdGlvbiI6Ik1ha2UgYW4gSFRUUChTKSByZXF1ZXN0IGFuZCBlaXRoZXIgcmV0dXJuIHRoZSBib2R5IG9yIHN0cmVh
  bSBpdCB0byBhIGZpbGUgKGBvdXRwdXRgKS4gVXNlcyBzdHJ1Y3R1cmVkIG9wdGlvbnMsIG5vdCBjdXJsIENMSSBmbGFncy4gU3Vw
  cG9ydHMgbWV0aG9kcywgaGVhZGVycywgYSB0ZXh0IG9yIEpTT04gYm9keSwgcmVkaXJlY3RzLCB0aW1lb3V0cywgYG1heEJ5dGVz
  YCwgYW5kIGBjaGVja3N1bWAgdmVyaWZpY2F0aW9uLiBVc2FibGUgYXMgYSBgcGlwZWAgc291cmNlLiIsIm11dGF0ZXMiOnRydWUs
  Im5hbWUiOiJjdXJsIiwicGlwZWFibGUiOiJzb3VyY2UifQ==
`;
export const curlTool: ToolSpec<Input> = toolSpec<Input>(CURL_META, [inputSchema, runCurl]);
