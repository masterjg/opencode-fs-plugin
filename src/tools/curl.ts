import { Type, type Static } from "@sinclair/typebox";
import type { TLiteral } from "@sinclair/typebox";
import type { TBoolean, TInteger, TObject, TOptional, TRecord, TString, TUnion, TUnknown } from "@sinclair/typebox";
import * as crypto from "node:crypto";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { errorMessage, FsError, fromErrno } from "../core/errors.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import type { PermissionGate } from "../core/permissions.js";

const METHODS: readonly [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
] = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
] as const;

const Schema: TObject<{ url: TString; method: TOptional<TUnion<TLiteral<"GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD">[]>>; headers: TOptional<TRecord<TString, TString>>; body: TOptional<TString>; json: TOptional<TUnknown>; output: TOptional<TString>; checksum: TOptional<TString>; maxBytes: TOptional<TInteger>; timeoutMs: TOptional<TInteger>; failOnError: TOptional<TBoolean>; followRedirects: TOptional<TBoolean>; maxRedirects: TOptional<TInteger>; }> = Type.Object(
  {
    url: Type.String({ minLength: 1, description: "Absolute http:// or https:// URL." }),
    method: Type.Optional(
      Type.Union(
        METHODS.map((method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD") : TLiteral<"GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD"> => Type.Literal(method)),
        { description: "HTTP method. Default: GET." },
      ),
    ),
    headers: Type.Optional(
      Type.Record(
        Type.String(),
        Type.String(),
        { description: "Request headers." },
      ),
    ),
    body: Type.Optional(Type.String({ description: "Raw request body text." })),
    json: Type.Optional(
      Type.Unknown({ description: "JSON request body; sets content-type: application/json." }),
    ),
    output: Type.Optional(
      Type.String({ description: "Download the response body here, streamed to a temp file then renamed." }),
    ),
    checksum: Type.Optional(
      Type.String({
        description: "Expected checksum as `<md5|sha1|sha256|sha512>:<hex>`; bare hex means sha256.",
      }),
    ),
    maxBytes: Type.Optional(
      Type.Integer({ minimum: 1, description: "Maximum response body bytes. Default: unlimited." }),
    ),
    timeoutMs: Type.Optional(
      Type.Integer({
        minimum: 100,
        maximum: 600_000,
        description: "Total request timeout. Default: 30000.",
      }),
    ),
    failOnError: Type.Optional(
      Type.Boolean({ description: "Treat HTTP 4xx/5xx as an error. Default: true." }),
    ),
    followRedirects: Type.Optional(
      Type.Boolean({ description: "Follow 3xx redirects. Default: true." }),
    ),
    maxRedirects: Type.Optional(
      Type.Integer({
        minimum: 0,
        maximum: 20,
        description: "Maximum redirects. Default: 10.",
      }),
    ),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD";

type Algorithm = "md5" | "sha1" | "sha256" | "sha512";

interface Checksum {
  algorithm: Algorithm;
  digest: string;
}

interface Hashers {
  update: (chunk: Buffer) => void;
  digests: () => { sha256: string; checksum: string | undefined };
}

/** Headers that are safe to resend to a different origin on a redirect. */
const SAFE_CROSS_ORIGIN_HEADERS: ReadonlySet<string> = new Set([
  "accept",
  "accept-language",
  "cache-control",
  "pragma",
  "range",
  "user-agent",
]);

/**
 * A permission assertion failed. It is wrapped so the outer fetch/stream error
 * mapper can rethrow the original denial instead of turning it into an
 * ordinary `io` error result.
 */
class PermissionDenied extends Error {
  /**
   * Constructor.
   *
   * @param {unknown} original
   */
  constructor(readonly original: unknown) {
    super(errorMessage(original));
    this.name = "PermissionDenied";
  }
}

/**
 * Decide whether a redirect hop may run, and with which headers. Same-origin
 * hops keep the caller's request unchanged. A cross-origin hop is fail-closed:
 * only a bodyless GET/HEAD with caller headers from the safe set is allowed.
 * Credentials, custom headers, unsafe methods and request bodies are refused
 * instead of being stripped or forwarded. An HTTPS to HTTP downgrade is always
 * refused. The input object is never mutated.
 *
 * @param {Record<string, string>} headers
 * @param {URL} from
 * @param {URL} to
 * @param {string} method
 * @param {boolean} hasBody
 * @returns {Record<string, string>}
 */
export function headersForRedirect(
  headers: Record<string, string>,
  from: URL,
  to: URL,
  method: string,
  hasBody: boolean,
): Record<string, string> {
  if (from.origin === to.origin) return headers;
  assertCrossOriginRedirect(
    from,
    to,
    hasBody,
    method,
  );
  const unsafe: string[] = Object.keys(headers).filter(
    (name: string) : boolean => !SAFE_CROSS_ORIGIN_HEADERS.has(name.toLowerCase()),
  );
  if (unsafe.length > 0) {
    throw new FsError(
      `Refusing a cross-origin redirect with caller headers: ${unsafe.join(", ")}.`,
      "unsupported",
    );
  }
  return headers;
}

/**
 * @param {URL} from
 * @param {URL} to
 * @param {boolean} hasBody
 * @param {string} method
 */
function assertCrossOriginRedirect(from: URL, to: URL, hasBody: boolean, method: string): void {
  // Checks run in the original refusal order: downgrade, credentials, body,
  // method. Each one is fail-closed, and the first that applies is reported.
  rejectIf(
    from.protocol === "https:" && to.protocol === "http:",
    `Refusing an HTTPS to HTTP redirect to "${String(to)}".`,
  );
  rejectIf(
    to.username.length > 0 || to.password.length > 0,
    `Refusing a cross-origin redirect to a URL with embedded credentials: "${to.origin}".`,
  );
  rejectIf(
    hasBody,
    `Refusing a cross-origin redirect that would resend a request body to "${to.origin}".`,
  );
  rejectIf(
    method !== "GET" && method !== "HEAD",
    `Refusing a cross-origin redirect for a ${method} request to "${to.origin}".`,
  );
}

/**
 * @param {boolean} blocked
 * @param {string} message
 */
function rejectIf(blocked: boolean, message: string): void {
  if (blocked) throw new FsError(message, "unsupported");
}

export const curlTool: ToolSpec<Input> = {
  name: "curl",
  description:
    "Make an HTTP(S) request and either return the body or stream it to a file (`output`). " +
    "Uses structured options, not curl CLI flags. Supports methods, headers, a text or JSON " +
    "body, redirects, timeouts, `maxBytes`, and `checksum` verification. Usable as a `pipe` source.",
  schema: Schema,
  pipeable: "source",
  mutates: true,
  async run(ctx: RunContext, input: { output?: string; checksum?: string; timeoutMs?: number; method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD"; headers?: Record<string, string>; body?: string; json?: unknown; maxBytes?: number; failOnError?: boolean; followRedirects?: boolean; maxRedirects?: number; url: string; }) : Promise<ToolResult> {
    const url: URL = parseUrl(input.url);
    const method: Method = resolveMethod(input);
    const headers: Record<string, string> = { ...input.headers };
    const body: string | undefined = applyJsonBody(input, headers);

    const timeoutMs: number = input.timeoutMs ?? 30_000;
    const controller: AbortController = new AbortController();
    let timedOut: boolean = false;
    const timer: NodeJS.Timeout = setTimeout(() : void => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    /** forwardAbort. */
    const forwardAbort: () => void = (): void => { controller.abort(); };
    ctx.signal.addEventListener(
      "abort",
      forwardAbort,
      { once: true },
    );
    const mapError: (error: unknown) => FsError = createErrorMapper(
      controller,
      (): boolean => timedOut,
      timeoutMs,
    );

    try {
      if (ctx.signal.aborted) throw new FsError("HTTP request aborted.", "interrupted");

      const { response, finalUrl }: { response: Response; finalUrl: string; } = await request(
        ctx,
        url,
        requestOptions(
          input,
          method,
          headers,
          body,
          controller,
          mapError,
        ),
      );

      const status: number = response.status;
      await assertHttpStatus(
        response,
        status,
        finalUrl,
        input,
        mapError,
      );

      const checksum: Checksum | undefined = input.checksum === undefined ? undefined : parseChecksum(input.checksum);
      const metadata: Metadata = {
        url: finalUrl,
        status: response.status,
        statusText: response.statusText,
        headers: Object.fromEntries(response.headers.entries()),
        method,
        output: input.output ?? null,
      };

      if (input.output !== undefined) {
        return await downloadResult(
          ctx,
          input.output,
          input,
          response,
          checksum,
          metadata,
          mapError,
        );
      }
      return await collectedResult(
        response,
        input.maxBytes,
        checksum,
        metadata,
        mapError,
      );
    } catch (error: unknown) {
      throw mapError(error);
    } finally {
      clearTimeout(timer);
      ctx.signal.removeEventListener("abort", forwardAbort);
    }
  },
};

interface Metadata {
  url: string;
  status: number;
  statusText: string;
  headers: Record<string, string>;
  method: Method;
  output: string | null;
}

/**
 * @param {Input} input
 * @returns {Method}
 */
function resolveMethod(input: Input): Method {
  if (input.body !== undefined && input.json !== undefined) {
    throw new FsError("body and json are mutually exclusive.", "invalid");
  }
  const method: Method = input.method ?? "GET";
  assertMethodAcceptsBody(method, input.body !== undefined || input.json !== undefined);
  return method;
}

/**
 * @param {Method} method
 * @param {boolean} body
 */
function assertMethodAcceptsBody(method: Method, body: boolean): void {
  if (body && (method === "GET" || method === "HEAD")) {
    throw new FsError(`${method} does not accept a request body.`, "invalid");
  }
}

/**
 * Resolves the request body. A JSON body is serialized and, unless the caller
 * already set one, declares its own content type.
 *
 * @param {Input} input
 * @param {Record<string, string>} headers
 * @returns {string | undefined}
 */
function applyJsonBody(input: Input, headers: Record<string, string>): string | undefined {
  if (input.json === undefined) return input.body;
  const body: string = JSON.stringify(input.json);
  const hasContentType: boolean = Object.keys(headers).some((key: string) : boolean => key.toLowerCase() === "content-type");
  if (!hasContentType) headers["content-type"] = "application/json";
  return body;
}

/**
 * Maps transport, timeout and permission failures to the error the tool
 * reports. A permission denial is rethrown unchanged so the host propagates it
 * instead of rendering `io`.
 *
 * @param {AbortController} controller
 * @param {() => boolean} isTimedOut
 * @param {number} timeoutMs
 * @returns {(error: unknown) => FsError}
 */
function createErrorMapper(
  controller: AbortController,
  isTimedOut: () => boolean,
  timeoutMs: number,
): (error: unknown) => FsError {
  return (error: unknown): FsError => {
    if (error instanceof PermissionDenied) throw error.original;
    if (error instanceof FsError) return error;
    if (controller.signal.aborted) {
      return new FsError(
        isTimedOut() ? `HTTP request timed out after ${String(timeoutMs)} ms.` : "HTTP request aborted.",
        "interrupted",
      );
    }
    return new FsError(`HTTP request failed: ${errorMessage(error)}`, "io");
  };
}

/**
 * @param {Input} input
 * @param {Method} method
 * @param {Record<string, string>} headers
 * @param {string | undefined} body
 * @param {AbortController} controller
 * @param {(error: unknown) => FsError} mapError
 * @returns {RequestOptions}
 */
function requestOptions(
  input: Input,
  method: Method,
  headers: Record<string, string>,
  body: string | undefined,
  controller: AbortController,
  mapError: (error: unknown) => FsError,
): RequestOptions {
  return {
    method,
    headers,
    ...(body === undefined ? {} : { body }),
    followRedirects: input.followRedirects !== false,
    maxRedirects: input.maxRedirects ?? 10,
    signal: controller.signal,
    mapError,
  };
}

/**
 * @param {Response} response
 * @param {number} status
 * @param {string} finalUrl
 * @param {Input} input
 * @param {(error: unknown) => FsError} mapError
 * @returns {Promise<void>}
 */
async function assertHttpStatus(
  response: Response,
  status: number,
  finalUrl: string,
  input: Input,
  mapError: (error: unknown) => FsError,
): Promise<void> {
  const manualRedirect: boolean =
    input.followRedirects === false && status >= 300 && status < 400;
  if (response.ok || manualRedirect || input.failOnError === false) return;
  const snippet: string = await readSnippet(
    response,
    4096,
    mapError,
  );
  const base: string = [
    `HTTP ${String(status)}`,
    response.statusText,
    `for ${finalUrl}`,
  ].join(" ");
  throw new FsError(snippet.length > 0 ? `${base}: ${snippet}` : base, "io");
}

/**
 * @param {RunContext} ctx
 * @param {string} output
 * @param {Input} input
 * @param {Response} response
 * @param {Checksum | undefined} checksum
 * @param {Metadata} metadata
 * @param {(error: unknown) => FsError} mapError
 * @returns {Promise<ToolResult>}
 */
async function downloadResult(
  ctx: RunContext,
  output: string,
  input: Input,
  response: Response,
  checksum: Checksum | undefined,
  metadata: Metadata,
  mapError: (error: unknown) => FsError,
): Promise<ToolResult> {
  const target: ResolvedTarget = await ctx.sandbox.resolveForCreate(output);
  try {
    await ctx.permission.assert([{ target, boundary: path.dirname(target.full) }]);
  } catch (error: unknown) {
    throw new PermissionDenied(error);
  }
  const downloaded: Downloaded = await download(
    target.full,
    response,
    input.maxBytes,
    checksum,
    mapError,
  );
  return textResult(
    `Downloaded ${String(downloaded.bytes)} bytes to ${output}\n`,
    {
      ...metadata,
      bytes: downloaded.bytes,
      sha256: downloaded.sha256,
      checksum: downloaded.checksum,
    },
  );
}

/**
 * @param {Response} response
 * @param {number | undefined} maxBytes
 * @param {Checksum | undefined} checksum
 * @param {Metadata} metadata
 * @param {(error: unknown) => FsError} mapError
 * @returns {Promise<ToolResult>}
 */
async function collectedResult(
  response: Response,
  maxBytes: number | undefined,
  checksum: Checksum | undefined,
  metadata: Metadata,
  mapError: (error: unknown) => FsError,
): Promise<ToolResult> {
  const collected: Collected = await collectBody(
    response,
    maxBytes,
    checksum,
    mapError,
  );
  return {
    stdout: collected.body,
    exitCode: 0,
    metadata: {
      ...metadata,
      bytes: collected.body.length,
      sha256: collected.sha256,
      checksum: collected.checksum,
    },
  };
}

interface RequestOptions {
  method: string;
  headers: Record<string, string>;
  body?: string;
  followRedirects: boolean;
  maxRedirects: number;
  signal: AbortSignal;
  mapError: (error: unknown) => FsError;
}

/**
 * @param {Parameters<ToolSpec<Input>["run"]>[0]} ctx
 * @param {URL} url
 * @param {RequestOptions} options
 * @returns {Promise<{ response: Response; finalUrl: string }>}
 */
async function request(
  ctx: Parameters<ToolSpec<Input>["run"]>[0],
  url: URL,
  options: RequestOptions,
): Promise<{ response: Response; finalUrl: string }> {
  const gate: PermissionGate = ctx.permissionFor("webfetch");
  let current: URL = url;
  let method: string = options.method;
  let body: string | undefined = options.body;
  let headers: Record<string, string> = options.headers;

  for (let redirects: number = 0; ; redirects++) {
    try {
      await gate.assertTrusted([current.toString()]);
    } catch (error: unknown) {
      throw new PermissionDenied(error);
    }
    const response: Response = await fetch(current, {
      method,
      headers,
      redirect: "manual",
      signal: options.signal,
      ...(body === undefined ? {} : { body }),
    }).catch((error: unknown) : never => {
      throw options.mapError(error);
    });

    if (!options.followRedirects) return { response, finalUrl: current.toString() };
    const location: string | null = redirectLocation(response);
    if (location === null) return { response, finalUrl: current.toString() };
    await assertRedirectBudget(
      response,
      redirects,
      options.maxRedirects,
    );

    const next: URL = nextRedirectUrl(
      location,
      current,
      options.mapError,
    );
    // A 303 always turns into a bodyless GET before the redirect policy is
    // evaluated, so a safe resulting GET may cross origins; 301/302 keep their
    // existing POST rewrite after the policy, and 307/308 keep method/body.
    if (response.status === 303) {
      method = "GET";
      body = undefined;
    }
    headers = headersForRedirect(
      headers,
      current,
      next,
      method,
      body !== undefined,
    );
    current = next;
    ({ method, body } = redirectRewrite(
      response.status,
      method,
      body,
    ));
  }
}

/**
 * @param {Response} response
 * @returns {null | string}
 */
function redirectLocation(response: Response): string | null {
  const location: string | null = response.headers.get("location");
  if (response.status < 300 || response.status >= 400 || location === null) return null;
  return location;
}

/**
 * @param {Response} response
 * @param {number} redirects
 * @param {number} maxRedirects
 * @returns {Promise<void>}
 */
async function assertRedirectBudget(
  response: Response,
  redirects: number,
  maxRedirects: number,
): Promise<void> {
  await response.body?.cancel().catch(() : undefined => undefined);
  if (redirects < maxRedirects) return;
  throw new FsError(`Too many redirects (max ${String(maxRedirects)}).`, "io");
}

/**
 * @param {string} location
 * @param {URL} current
 * @param {(error: unknown) => FsError} mapError
 * @returns {URL}
 */
function nextRedirectUrl(
  location: string,
  current: URL,
  mapError: (error: unknown) => FsError,
): URL {
  try {
    return parseUrl(new URL(location, current).toString());
  } catch (error: unknown) {
    throw mapError(error);
  }
}

/**
 * @param {number} status
 * @param {string} method
 * @param {string | undefined} body
 * @returns {{ method: string; body: string | undefined }}
 */
function redirectRewrite(
  status: number,
  method: string,
  body: string | undefined,
): { method: string; body: string | undefined } {
  if (status === 303) return { method: "GET", body: undefined };
  if ((status === 301 || status === 302) && method === "POST") return { method: "GET", body: undefined };
  return { method, body };
}

interface Collected {
  body: Buffer;
  sha256: string;
  checksum: string | undefined;
}

interface Downloaded extends Collected {
  bytes: number;
}

/**
 * @param {Response} response
 * @param {number | undefined} maxBytes
 * @param {Checksum | undefined} checksum
 * @param {(error: unknown) => FsError} mapError
 * @returns {Promise<Collected>}
 */
async function collectBody(
  response: Response,
  maxBytes: number | undefined,
  checksum: Checksum | undefined,
  mapError: (error: unknown) => FsError,
): Promise<Collected> {
  const chunks: Buffer[] = [];
  let total: number = 0;
  const hashers: { update: (chunk: Buffer) => void; digests: () => { sha256: string; checksum: string | undefined; }; } = makeHashers(checksum);
  const chunkStream: AsyncIterable<Buffer> = bodyChunks(response, mapError);
  for await (const chunk of chunkStream) {
    total += chunk.length;
    if (maxBytes !== undefined && total > maxBytes) {
      throw new FsError(`Response exceeded maxBytes (${String(maxBytes)}).`, "invalid");
    }
    hashers.update(chunk);
    chunks.push(chunk);
  }
  return { body: Buffer.concat(chunks), ...hashers.digests() };
}

/**
 * @param {string} full
 * @param {Response} response
 * @param {number | undefined} maxBytes
 * @param {Checksum | undefined} checksum
 * @param {(error: unknown) => FsError} mapError
 * @returns {Promise<Downloaded>}
 */
async function download(
  full: string,
  response: Response,
  maxBytes: number | undefined,
  checksum: Checksum | undefined,
  mapError: (error: unknown) => FsError,
): Promise<Downloaded> {
  const directory: string = path.dirname(full);
  const temp: string = path.join(
    directory,
    `.${path.basename(full)}.${crypto.randomBytes(6).toString("hex")}.part`,
  );
  let handle: Awaited<ReturnType<typeof fs.open>> | undefined;
  let bytes: number = 0;
  const hashers: { update: (chunk: Buffer) => void; digests: () => { sha256: string; checksum: string | undefined; }; } = makeHashers(checksum);
  try {
    handle = await fs.open(temp, "wx");
    const chunkStream: AsyncIterable<Buffer> = bodyChunks(response, mapError);
  for await (const chunk of chunkStream) {
      bytes += chunk.length;
      if (maxBytes !== undefined && bytes > maxBytes) {
        throw new FsError(`Response exceeded maxBytes (${String(maxBytes)}).`, "invalid");
      }
      hashers.update(chunk);
      await writeChunkFully(handle, chunk);
    }
    await handle.close();
    handle = undefined;
    const digests: { sha256: string; checksum: string | undefined; } = hashers.digests();
    await fs.rename(temp, full);
    return {
      body: Buffer.alloc(0),
      bytes,
      ...digests,
    };
  } catch (error: unknown) {
    await handle?.close().catch(() : undefined => undefined);
    await fs.rm(temp, { force: true }).catch(() : undefined => undefined);
    if (error instanceof FsError) throw error;
    throw fromErrno(error);
  }
}

interface WriteHandle {
  write(
    buffer: Buffer,
    offset: number,
    length: number,
  ): Promise<{ bytesWritten: number }>;
}

/**
 * Write every byte of a chunk. `FileHandle.write` may write less than the whole
 * buffer in one call; keep going until the chunk is complete and fail on a
 * zero-progress write rather than silently truncating the download.
 *
 * @param {WriteHandle} handle
 * @param {Buffer} chunk
 * @returns {Promise<void>}
 */
export async function writeChunkFully(handle: WriteHandle, chunk: Buffer): Promise<void> {
  let offset: number = 0;
  while (offset < chunk.length) {
    const { bytesWritten }: { bytesWritten: number; } = await handle.write(
      chunk,
      offset,
      chunk.length - offset,
    );
    if (bytesWritten <= 0) {
      throw new FsError("Download write made no progress.", "io");
    }
    offset += bytesWritten;
  }
}

/**
 * @param {Checksum | undefined} checksum
 * @returns {Hashers}
 */
function makeHashers(checksum: Checksum | undefined): Hashers {
  const sha256: crypto.Hash = crypto.createHash("sha256");
  const other: crypto.Hash | undefined =
    checksum === undefined || checksum.algorithm === "sha256"
      ? undefined
      : crypto.createHash(checksum.algorithm);
  return {
    update(chunk: Buffer) : void {
      sha256.update(chunk);
      other?.update(chunk);
    },
    digests() : { sha256: string; checksum: string | undefined; } {
      const sha256Hex: string = sha256.digest("hex");
      const actual: string | undefined = checksum === undefined ? undefined : other === undefined ? sha256Hex : other.digest("hex");
      if (checksum !== undefined && actual !== checksum.digest) {
        throw new FsError(
          `Checksum mismatch: expected ${checksum.algorithm}:${checksum.digest}, got ${checksum.algorithm}:${String(actual)}.`,
          "checksum",
        );
      }
      return { sha256: sha256Hex, checksum: actual };
    },
  };
}

/**
 * @param {Response} response
 * @param {(error: unknown) => FsError} mapError
 * @returns {AsyncGenerator<Buffer>}
 */
async function* bodyChunks(
  response: Response,
  mapError: (error: unknown) => FsError,
): AsyncGenerator<Buffer> {
  if (response.body === null) return;
  const body: AsyncIterable<Uint8Array> = response.body;
  try {
    for await (const chunk of body) {
      yield Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    }
  } catch (error: unknown) {
    throw mapError(error);
  }
}

/**
 * @param {Response} response
 * @param {number} limit
 * @param {(error: unknown) => FsError} mapError
 * @returns {Promise<string>}
 */
async function readSnippet(
  response: Response,
  limit: number,
  mapError: (error: unknown) => FsError,
): Promise<string> {
  const chunks: Buffer[] = [];
  let total: number = 0;
  const chunkStream: AsyncIterable<Buffer> = bodyChunks(response, mapError);
  for await (const chunk of chunkStream) {
    chunks.push(chunk);
    total += chunk.length;
    if (total >= limit) break;
  }
  return Buffer.concat(chunks).subarray(0, limit).toString("utf8").trim();
}

/**
 * @param {string} value
 * @returns {URL}
 */
function parseUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new FsError(`Invalid URL: "${value}".`, "invalid");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new FsError(`Unsupported URL scheme "${url.protocol}" (only http and https).`, "unsupported");
  }
  return url;
}

/**
 * @param {string} value
 * @returns {Checksum}
 */
function parseChecksum(value: string): Checksum {
  const match: RegExpExecArray | null = /^(?:(md5|sha1|sha256|sha512):)?([0-9a-fA-F]+)$/.exec(value.trim());
  if (match === null) {
    throw new FsError(`Invalid checksum: "${value}" (use <algorithm>:<hex>).`, "invalid");
  }
  return {
    algorithm: (match[1] ?? "sha256") as Algorithm,
    digest: String(match[2]).toLowerCase(),
  };
}
