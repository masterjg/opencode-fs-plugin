import { Type, type Static } from "@sinclair/typebox";
import type { TLiteral } from "@sinclair/typebox";
import type { TBoolean, TInteger, TObject, TOptional, TRecord, TString, TUnion, TUnknown } from "@sinclair/typebox";
import * as crypto from "node:crypto";
import { timeoutMsField } from "../core/schema-fields.js";
import { fs, getRuntime } from "../core/runtime.js";
import * as path from "node:path";
import { errorMessage, FsError, fromErrno } from "../core/errors.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import type { PermissionGate } from "../core/permissions.js";

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"] as const;

type Method = (typeof METHODS)[number];

type Algorithm = "md5" | "sha1" | "sha256" | "sha512";

type ErrorMapper = (error: unknown) => FsError;

const Schema: TObject<{ url: TString; method: TOptional<TUnion<TLiteral<Method>[]>>; headers: TOptional<TRecord<TString, TString>>; body: TOptional<TString>; json: TOptional<TUnknown>; output: TOptional<TString>; checksum: TOptional<TString>; maxBytes: TOptional<TInteger>; timeoutMs: TOptional<TInteger>; failOnError: TOptional<TBoolean>; followRedirects: TOptional<TBoolean>; maxRedirects: TOptional<TInteger>; }> = Type.Object({
  url: Type.String({ minLength: 1, description: "Absolute http:// or https:// URL." }),
  method: Type.Optional(Type.Union(METHODS.map((method: Method) : TLiteral<Method> => Type.Literal(method)), { description: "HTTP method. Default: GET." })),
  headers: Type.Optional(Type.Record(Type.String(), Type.String(), { description: "Request headers." })),
  body: Type.Optional(Type.String({ description: "Raw request body text." })),
  json: Type.Optional(Type.Unknown({ description: "JSON request body; sets content-type: application/json." })),
  output: Type.Optional(Type.String({ description: "Download the response body here, streamed to a temp file then renamed." })),
  checksum: Type.Optional(Type.String({ description: "Expected checksum as `<md5|sha1|sha256|sha512>:<hex>`; bare hex means sha256." })),
  maxBytes: Type.Optional(Type.Integer({ minimum: 1, description: "Maximum response body bytes. Default: unlimited." })),
  timeoutMs: timeoutMsField("Total request timeout. Default: 30000."),
  failOnError: Type.Optional(Type.Boolean({ description: "Treat HTTP 4xx/5xx as an error. Default: true." })),
  followRedirects: Type.Optional(Type.Boolean({ description: "Follow 3xx redirects. Default: true." })),
  maxRedirects: Type.Optional(Type.Integer({ minimum: 0, maximum: 20, description: "Maximum redirects. Default: 10." })),
}, { additionalProperties: false });

/** Default total request timeout in milliseconds. */
const DEFAULT_TIMEOUT_MS: number = 30_000;

interface Checksum { algorithm: Algorithm; digest: string }

interface Digests { sha256: string; checksum: string | undefined }

interface Hashers { update: (chunk: Buffer) => void; digests: () => Digests }

interface Metadata { url: string; status: number; statusText: string; headers: Record<string, string>; method: Method; output: string | null }

interface PreparedRequest { method: Method; headers: Record<string, string>; body: string | undefined }

interface Collected extends Digests { body: Buffer }

interface Downloaded extends Collected { bytes: number }

interface WriteHandle { write(buffer: Buffer, offset: number, length: number): Promise<{ bytesWritten: number }> }

interface RequestOptions { method: string; headers: Record<string, string>; body?: string; followRedirects: boolean; maxRedirects: number; signal: AbortSignal; mapError: ErrorMapper }

interface RequestResult { response: Response; finalUrl: string }

interface RedirectState { next: URL; method: string; body: string | undefined; headers: Record<string, string> }

interface StatusCheck { readonly response: Response; readonly finalUrl: string; readonly input: Input; readonly mapError: ErrorMapper }

interface Delivery { readonly ctx: RunContext; readonly response: Response; readonly input: Input; readonly finalUrl: string; readonly method: Method; readonly mapError: ErrorMapper }

interface DownloadPlan { readonly full: string; readonly reader: BodyReader; readonly checksum: Checksum | undefined }

/** A response body read with its error mapper and optional byte cap. */
interface BodyReader { readonly response: Response; readonly mapError: ErrorMapper; readonly maxBytes: number | undefined }

type Input = Static<typeof Schema>;

/** Headers that are safe to resend to a different origin on a redirect. */
const SAFE_CROSS_ORIGIN_HEADERS: ReadonlySet<string> = new Set(["accept", "accept-language", "cache-control", "pragma", "range", "user-agent"]);

/** Response bytes inspected in an HTTP error message. */
const SNIPPET_BYTES: number = 4096;

/** A permission assertion failed; the outer mapper rethrows the original. */
class PermissionDenied extends Error {
  /**
   * @param original -
   */
  constructor(readonly original: unknown) {
    super(errorMessage(original));
    this.name = "PermissionDenied";
  }
}

/**
 * Runs one permission assertion, wrapping a denial so the outer fetch/stream
 * error mapper can rethrow the original instead of an ordinary `io` error.
 *
 * @param assert -
 * @returns
 */
async function guardedPermission(assert: () => Promise<void>): Promise<void> {
  try {
    await assert();
  } catch (error: unknown) {
    throw new PermissionDenied(error);
  }
}

/**
 * Same-origin hops keep the request headers. A cross-origin hop is fail-closed:
 * only a bodyless GET/HEAD with caller headers from the safe set is allowed,
 * and an HTTPS to HTTP downgrade is always refused.
 *
 * @param headers -
 * @param from -
 * @param to -
 * @param method -
 * @param hasBody -
 * @returns
 */
export function headersForRedirect(
  headers: Record<string, string>,
  from: URL,
  to: URL,
  method: string,
  hasBody: boolean,
): Record<string, string> {
  if (from.origin === to.origin) return headers;
  const refusal: string | undefined = crossOriginRefusal(from, to, method, hasBody);
  if (refusal !== undefined) throw new FsError(refusal, "unsupported");
  const unsafe: string[] = Object.keys(headers).filter((name: string) : boolean => !SAFE_CROSS_ORIGIN_HEADERS.has(name.toLowerCase()));
  if (unsafe.length > 0) throw new FsError(`Refusing a cross-origin redirect with caller headers: ${unsafe.join(", ")}.`, "unsupported");
  return headers;
}

/**
 * Returns the first cross-origin refusal: downgrade, credentials, body, method.
 *
 * @param from -
 * @param to -
 * @param method -
 * @param hasBody -
 * @returns
 */
function crossOriginRefusal(from: URL, to: URL, method: string, hasBody: boolean): string | undefined {
  if (isDowngrade(from, to)) return `Refusing an HTTPS to HTTP redirect to "${String(to)}".`;
  if (hasCredentials(to)) return `Refusing a cross-origin redirect to a URL with embedded credentials: "${to.origin}".`;
  if (hasBody) return `Refusing a cross-origin redirect that would resend a request body to "${to.origin}".`;
  if (method !== "GET" && method !== "HEAD") return `Refusing a cross-origin redirect for a ${method} request to "${to.origin}".`;
  return undefined;
}

/**
 * @param from -
 * @param to -
 * @returns
 */
function isDowngrade(from: URL, to: URL): boolean {
  return from.protocol === "https:" && to.protocol === "http:";
}

/**
 * @param to -
 * @returns
 */
function hasCredentials(to: URL): boolean {
  return to.username.length > 0 || to.password.length > 0;
}

/**
 * Performs one HTTP(S) request and delivers the response as a file or body.
 *
 * @param ctx -
 * @param input -
 * @returns
 */
async function runCurl(ctx: RunContext, input: Input): Promise<ToolResult> {
  const url: URL = parseUrl(input.url);
  const { method, headers, body }: PreparedRequest = prepareRequest(input);
  const timeoutMs: number = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller: AbortController = new AbortController();
  let timedOut: boolean = false;
  const timer: NodeJS.Timeout = setTimeout(() : void => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  /** Aborts the request when the caller cancels. */
  const forwardAbort: () => void = (): void => { controller.abort(); };
  ctx.signal.addEventListener("abort", forwardAbort, { once: true });
  const mapError: ErrorMapper = errorMapper({ controller, isTimedOut: (): boolean => timedOut, timeoutMs });

  try {
    if (ctx.signal.aborted) throw new FsError("HTTP request aborted.", "interrupted");
    const options: RequestOptions = requestOptions({ input, method, headers, body, controller, mapError });
    const { response, finalUrl }: RequestResult = await request(ctx, { url, options });
    await assertHttpStatus({ response, finalUrl, input, mapError });
    return await deliver({ ctx, response, input, finalUrl, method, mapError });
  } catch (error: unknown) {
    throw mapError(error);
  } finally {
    clearTimeout(timer);
    ctx.signal.removeEventListener("abort", forwardAbort);
  }
}

export const curlTool: ToolSpec<Input> = {
  run: runCurl,
  schema: Schema,
  name: "curl",
  description: "Make an HTTP(S) request and either return the body or stream it to a file (`output`). Uses structured options, not curl CLI flags. Supports methods, headers, a text or JSON body, redirects, timeouts, `maxBytes`, and `checksum` verification. Usable as a `pipe` source.",
  pipeable: "source",
  mutates: true,
};

/**
 * Resolves the method, headers and body. `body` and `json` are exclusive, GET
 * and HEAD reject a body, and a JSON body declares its own content type.
 *
 * @param input -
 * @returns
 */
function prepareRequest(input: Input): PreparedRequest {
  const method: Method = requestMethod(input);
  const headers: Record<string, string> = { ...input.headers };
  if (input.json === undefined) return { method, headers, body: input.body };
  const body: string = JSON.stringify(input.json);
  const hasContentType: boolean = Object.keys(headers).some((key: string) : boolean => key.toLowerCase() === "content-type");
  if (!hasContentType) headers["content-type"] = "application/json";
  return { method, headers, body };
}

/**
 * Resolves the method and rejects a body on a bodyless method.
 *
 * @param input -
 * @returns
 */
function requestMethod(input: Input): Method {
  if (input.body !== undefined && input.json !== undefined) throw new FsError("body and json are mutually exclusive.", "invalid");
  const method: Method = input.method ?? "GET";
  assertMethodAcceptsBody(method, hasRequestBody(input));
  return method;
}

/**
 * @param input -
 * @returns
 */
function hasRequestBody(input: Input): boolean {
  return input.body !== undefined || input.json !== undefined;
}

/**
 * @param method -
 * @param hasBody -
 */
function assertMethodAcceptsBody(method: Method, hasBody: boolean): void {
  if (hasBody && (method === "GET" || method === "HEAD")) throw new FsError(`${method} does not accept a request body.`, "invalid");
}

/** One timeout-aware error mapper configuration. */
interface ErrorMapperConfig { readonly controller: AbortController; readonly isTimedOut: () => boolean; readonly timeoutMs: number }

/**
 * Maps transport, timeout and permission failures to the tool error. A
 * permission denial is rethrown unchanged so the host propagates it.
 *
 * @param config -
 * @returns
 */
function errorMapper(config: ErrorMapperConfig): ErrorMapper {
  return (error: unknown): FsError => {
    if (error instanceof PermissionDenied) throw error.original;
    if (error instanceof FsError) return error;
    if (config.controller.signal.aborted) return new FsError(config.isTimedOut() ? `HTTP request timed out after ${String(config.timeoutMs)} ms.` : "HTTP request aborted.", "interrupted");
    return new FsError(`HTTP request failed: ${errorMessage(error)}`, "io");
  };
}

/**
 * @param check -
 * @returns
 */
async function assertHttpStatus({ response, finalUrl, input, mapError }: StatusCheck): Promise<void> {
  const status: number = response.status;
  const manualRedirect: boolean = input.followRedirects === false && status >= 300 && status < 400;
  if (response.ok || manualRedirect || input.failOnError === false) return;
  const snippet: string = await readSnippet(response, mapError);
  const base: string = [`HTTP ${String(status)}`, response.statusText, `for ${finalUrl}`].join(" ");
  throw new FsError(snippet.length > 0 ? `${base}: ${snippet}` : base, "io");
}

/**
 * @param response -
 * @param finalUrl -
 * @param method -
 * @param output -
 * @returns
 */
function responseMetadata(response: Response, finalUrl: string, method: Method, output: string | null): Metadata {
  const headers: Record<string, string> = Object.fromEntries(response.headers.entries());
  return { url: finalUrl, status: response.status, statusText: response.statusText, headers, method, output };
}

/**
 * Delivers the response as a file or collected body.
 *
 * @param delivery - Delivery context.
 * @returns The tool result.
 */
async function deliver({ ctx, response, input, finalUrl, method, mapError }: Readonly<Delivery>): Promise<ToolResult> {
  const metadata: Metadata = responseMetadata(response, finalUrl, method, input.output ?? null);
  const checksum: Checksum | undefined = input.checksum === undefined ? undefined : parseChecksum(input.checksum);
  const reader: BodyReader = { response, mapError, maxBytes: input.maxBytes };
  if (input.output === undefined) {
    const collected: Collected = await collectBody(reader, checksum);
    return { stdout: collected.body, exitCode: 0, metadata: { ...metadata, bytes: collected.body.length, sha256: collected.sha256, checksum: collected.checksum } };
  }
  const target: ResolvedTarget = await ctx.sandbox.resolveForCreate(input.output);
  await guardedPermission(() : Promise<void> => ctx.permission.assert([{ target, boundary: path.dirname(target.full) }]));
  const downloaded: Downloaded = await download({ full: target.full, reader, checksum });
  return textResult(`Downloaded ${String(downloaded.bytes)} bytes to ${input.output}\n`, { ...metadata, bytes: downloaded.bytes, sha256: downloaded.sha256, checksum: downloaded.checksum });
}

/** One prepared request and its abort/error state. */
interface RequestSetup { readonly input: Input; readonly method: Method; readonly headers: Record<string, string>; readonly body: string | undefined; readonly controller: AbortController; readonly mapError: ErrorMapper }

/**
 * @param setup -
 * @returns
 */
function requestOptions({ input, method, headers, body, controller, mapError }: RequestSetup): RequestOptions {
  return { method, headers, ...(body === undefined ? {} : { body }), followRedirects: input.followRedirects !== false, maxRedirects: input.maxRedirects ?? 10, signal: controller.signal, mapError };
}

/**
 * @param ctx -
 * @param job -
 * @returns
 */
const request = async (ctx: RunContext, job: { url: URL; options: RequestOptions }): Promise<RequestResult> => {
  const { url, options }: { url: URL; options: RequestOptions } = job;
  const gate: PermissionGate = ctx.permissionFor("webfetch");
  let current: URL = url;
  let { method, body, headers }: RequestOptions = options;

  for (let redirects: number = 0; ; redirects++) {
    await guardedPermission(() : Promise<void> => gate.assertTrusted([current.toString()]));
    const response: Response = await getRuntime().fetch(current, { method, headers, redirect: "manual", signal: options.signal, ...(body === undefined ? {} : { body }) }).catch((error: unknown) : never => {
      throw options.mapError(error);
    });
    if (!options.followRedirects) return { response, finalUrl: current.toString() };
    const step: RedirectState | null = await redirectStep({ hop: { response, current, redirects, options }, outgoing: { method, body, headers } });
    if (step === null) return { response, finalUrl: current.toString() };
    ({ method, body, headers } = step);
    current = step.next;
  }
}

/** The current hop and request state considered by one redirect decision. */
interface RedirectStep {
  readonly hop: { response: Response; current: URL; redirects: number; options: RequestOptions };
  readonly outgoing: { method: string; body: string | undefined; headers: Record<string, string> };
}

/**
 * Applies one redirect hop, or returns null when the response is final.
 *
 * @param step -
 * @returns
 */
async function redirectStep(step: RedirectStep): Promise<RedirectState | null> {
  const { hop: { response, current, redirects, options }, outgoing: { method: initialMethod, body: initialBody, headers: initialHeaders } }: RedirectStep = step;
  const location: string | null = redirectLocation(response);
  if (location === null) return null;
  await response.body?.cancel().catch(() : undefined => undefined);
  if (redirects >= options.maxRedirects) throw new FsError(`Too many redirects (max ${String(options.maxRedirects)}).`, "io");
  const next: URL = nextRedirectUrl(location, current, options.mapError);
  // A 303 becomes a bodyless GET before the policy; 301/302 rewrite POST after.
  let method: string = response.status === 303 ? "GET" : initialMethod;
  let body: string | undefined = response.status === 303 ? undefined : initialBody;
  const headers: Record<string, string> = headersForRedirect(initialHeaders, current, next, method, body !== undefined);
  ({ method, body } = rewriteAfterPolicy(response.status, method, body));
  return { next, method, body, headers };
}

/**
 * Rewrites a POST to a bodyless GET for 301/302 after the redirect policy.
 *
 * @param status -
 * @param method -
 * @param body -
 * @returns
 */
function rewriteAfterPolicy(status: number, method: string, body: string | undefined): { method: string; body: string | undefined } {
  if ((status === 301 || status === 302) && method === "POST") return { method: "GET", body: undefined };
  return { method, body };
}

/**
 * @param response -
 * @returns
 */
function redirectLocation(response: Response): string | null {
  const location: string | null = response.headers.get("location");
  if (response.status < 300 || response.status >= 400 || location === null) return null;
  return location;
}

/**
 * @param location -
 * @param current -
 * @param mapError -
 * @returns
 */
function nextRedirectUrl(location: string, current: URL, mapError: ErrorMapper): URL {
  const next: URL | null = URL.parse(location, current.href);
  if (next === null) throw mapError(new TypeError(`Invalid URL: ${location}`));
  return parseUrl(next.toString());
}

/**
 * Streams the body through one sink, enforcing the optional byte cap.
 *
 * @param reader -
 * @param sink -
 * @returns
 */
async function consumeBody({ reader, sink }: { reader: BodyReader; sink: (chunk: Buffer) => void | Promise<void> }): Promise<number> {
  let total: number = 0;
  for await (const chunk of bodyChunks(reader.response, reader.mapError)) {
    total += chunk.length;
    if (reader.maxBytes !== undefined && total > reader.maxBytes) throw new FsError(`Response exceeded maxBytes (${String(reader.maxBytes)}).`, "invalid");
    await sink(chunk);
  }
  return total;
}

/**
 * @param reader -
 * @param checksum -
 * @returns
 */
async function collectBody(reader: BodyReader, checksum: Checksum | undefined): Promise<Collected> {
  const chunks: Buffer[] = [];
  const hashers: Hashers = makeHashers(checksum);
  await consumeBody({ reader, sink: (chunk: Buffer) : void => {
    hashers.update(chunk);
    chunks.push(chunk);
  } });
  return { body: Buffer.concat(chunks), ...hashers.digests() };
}

/** Downloads the body to a temp file, then renames it.
 *
 * @returns */
async function download({ full, reader, checksum }: DownloadPlan): Promise<Downloaded> {
  const directory: string = path.dirname(full);
  const temp: string = path.join(directory, `.${path.basename(full)}.${crypto.randomBytes(6).toString("hex")}.part`);
  let handle: Awaited<ReturnType<typeof fs.open>> | undefined;
  try {
    const file: Awaited<ReturnType<typeof fs.open>> = await fs.open(temp, "wx");
    handle = file;
    const hashers: Hashers = makeHashers(checksum);
    const bytes: number = await consumeBody({ reader, sink: async (chunk: Buffer) : Promise<void> => {
      hashers.update(chunk);
      await writeChunkFully(file, chunk);
    } });
    await file.close();
    handle = undefined;
    const digests: Digests = hashers.digests();
    await fs.rename(temp, full);
    return { body: Buffer.alloc(0), bytes, ...digests };
  } catch (error: unknown) {
    await handle?.close().catch(() : undefined => undefined);
    await fs.rm(temp, { force: true }).catch(() : undefined => undefined);
    if (error instanceof FsError) throw error;
    throw fromErrno(error);
  }
}

/**
 * Writes every byte of a chunk; a zero-progress write fails instead of truncating.
 *
 * @param handle -
 * @param chunk -
 * @returns
 */
export async function writeChunkFully(handle: WriteHandle, chunk: Buffer): Promise<void> {
  let remaining: number = chunk.length;
  let position: number = 0;
  while (remaining > 0) {
    const result: { bytesWritten: number } = await handle.write(chunk, position, remaining);
    if (result.bytesWritten <= 0) throw new FsError("Download write made no progress.", "io");
    position += result.bytesWritten;
    remaining -= result.bytesWritten;
  }
}

/**
 * @param checksum -
 * @returns
 */
function makeHashers(checksum: Checksum | undefined): Hashers {
  const sha256: crypto.Hash = crypto.createHash("sha256");
  const other: crypto.Hash | undefined = checksum === undefined || checksum.algorithm === "sha256" ? undefined : crypto.createHash(checksum.algorithm);
  return {
    update(chunk: Buffer) : void {
      sha256.update(chunk);
      other?.update(chunk);
    },
    digests() : Digests {
      const sha256Hex: string = sha256.digest("hex");
      const actual: string | undefined = checksum === undefined ? undefined : other === undefined ? sha256Hex : other.digest("hex");
      if (checksum !== undefined && actual !== checksum.digest) throw new FsError(`Checksum mismatch: expected ${checksum.algorithm}:${checksum.digest}, got ${checksum.algorithm}:${String(actual)}.`, "checksum");
      return { sha256: sha256Hex, checksum: actual };
    },
  };
}

/**
 * @param response -
 * @param mapError -
 * @returns
 */
async function* bodyChunks(response: Response, mapError: ErrorMapper): AsyncGenerator<Buffer> {
  if (response.body === null) return;
  const body: AsyncIterable<Uint8Array> = response.body;
  try {
    for await (const chunk of body) yield Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
  } catch (error: unknown) {
    throw mapError(error);
  }
}

/**
 * Reads a short body snippet from a failed response.
 *
 * @param response - Failed response.
 * @param mapError - Request error mapper.
 * @returns Trimmed body text.
 */
const readSnippet = async (response: Response, mapError: ErrorMapper): Promise<string> => {
  const chunks: Buffer[] = [];
  let total: number = 0;
  for await (const chunk of bodyChunks(response, mapError)) {
    chunks.push(chunk);
    total += chunk.length;
    if (total >= SNIPPET_BYTES) break;
  }
  return Buffer.concat(chunks).subarray(0, SNIPPET_BYTES).toString("utf8").trim();
};

/**
 * @param value -
 * @returns
 */
function parseUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new FsError(`Invalid URL: "${value}".`, "invalid");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new FsError(`Unsupported URL scheme "${url.protocol}" (only http and https).`, "unsupported");
  return url;
}

/**
 * @param value -
 * @returns
 */
function parseChecksum(value: string): Checksum {
  const match: RegExpExecArray | null = /^(?:(md5|sha1|sha256|sha512):)?([0-9a-fA-F]+)$/.exec(value.trim());
  if (match === null) throw new FsError(`Invalid checksum: "${value}" (use <algorithm>:<hex>).`, "invalid");
  return { algorithm: (match[1] ?? "sha256") as Algorithm, digest: String(match[2]).toLowerCase() };
}
