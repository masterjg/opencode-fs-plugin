/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TLiteral } from "@sinclair/typebox";
import type { TBoolean, TInteger, TObject, TOptional, TRecord, TString, TUnion, TUnknown } from "@sinclair/typebox";
import * as crypto from "node:crypto";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { Readable } from "node:stream";
import { errorMessage, FsError, fromErrno } from "../core/errors.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import type { PermissionGate } from "../core/permissions.js";

const METHODS: readonly ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"] = [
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
      Type.Integer({ minimum: 100, maximum: 600_000, description: "Total request timeout. Default: 30000." }),
    ),
    failOnError: Type.Optional(
      Type.Boolean({ description: "Treat HTTP 4xx/5xx as an error. Default: true." }),
    ),
    followRedirects: Type.Optional(
      Type.Boolean({ description: "Follow 3xx redirects. Default: true." }),
    ),
    maxRedirects: Type.Optional(
      Type.Integer({ minimum: 0, maximum: 20, description: "Maximum redirects. Default: 10." }),
    ),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

type Algorithm = "md5" | "sha1" | "sha256" | "sha512";

interface Checksum {
  algorithm: Algorithm;
  digest: string;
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
  if (from.protocol === "https:" && to.protocol === "http:") {
    throw new FsError(`Refusing an HTTPS to HTTP redirect to "${to}".`, "unsupported");
  }
  if (from.origin === to.origin) return headers;
  if (to.username.length > 0 || to.password.length > 0) {
    throw new FsError(
      `Refusing a cross-origin redirect to a URL with embedded credentials: "${to.origin}".`,
      "unsupported",
    );
  }
  if (hasBody) {
    throw new FsError(
      `Refusing a cross-origin redirect that would resend a request body to "${to.origin}".`,
      "unsupported",
    );
  }
  if (method !== "GET" && method !== "HEAD") {
    throw new FsError(
      `Refusing a cross-origin redirect for a ${method} request to "${to.origin}".`,
      "unsupported",
    );
  }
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

export const curlTool: ToolSpec<Input> = {
  name: "curl",
  description:
    "Make an HTTP(S) request and either return the body or stream it to a file (`output`). " +
    "Uses structured options, not curl CLI flags. Supports methods, headers, a text or JSON " +
    "body, redirects, timeouts, `maxBytes`, and `checksum` verification. Usable as a `pipe` source.",
  schema: Schema,
  pipeable: "source",
  mutates: true,
  async run(ctx: RunContext, input: { output?: string; checksum?: string; timeoutMs?: number; method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD"; headers?: { [x: string]: string; }; body?: string; json?: unknown; maxBytes?: number; failOnError?: boolean; followRedirects?: boolean; maxRedirects?: number; url: string; }) : Promise<ToolResult> {
    const url: URL = parseUrl(input.url);
    if (input.body !== undefined && input.json !== undefined) {
      throw new FsError("body and json are mutually exclusive.", "invalid");
    }
    const method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" = input.method ?? "GET";
    if ((input.body !== undefined || input.json !== undefined) && (method === "GET" || method === "HEAD")) {
      throw new FsError(`${method} does not accept a request body.`, "invalid");
    }

    const headers: Record<string, string> = { ...(input.headers ?? {}) };
    let body: string | undefined = input.body;
    if (input.json !== undefined) {
      body = JSON.stringify(input.json);
      const hasContentType: boolean = Object.keys(headers).some((key: string) : boolean => key.toLowerCase() === "content-type");
      if (!hasContentType) headers["content-type"] = "application/json";
    }

    const timeoutMs: number = input.timeoutMs ?? 30_000;
    const controller: AbortController = new AbortController();
    let timedOut: boolean = false;
    const timer: NodeJS.Timeout = setTimeout(() : void => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const forwardAbort: () => void = (): void => controller.abort();
    ctx.signal.addEventListener(
      "abort",
      forwardAbort,
      { once: true },
    );
    const mapError: (error: unknown) => FsError = (error: unknown): FsError => {
      // A permission denial is not a transport failure: preserve the host's
      // error so plugin execute propagates it instead of rendering `io`.
      if (error instanceof PermissionDenied) throw error.original;
      if (error instanceof FsError) return error;
      if (controller.signal.aborted) {
        return new FsError(
          timedOut ? `HTTP request timed out after ${timeoutMs} ms.` : "HTTP request aborted.",
          "interrupted",
        );
      }
      return new FsError(`HTTP request failed: ${errorMessage(error)}`, "io");
    };

    try {
      if (ctx.signal.aborted) throw new FsError("HTTP request aborted.", "interrupted");

      const { response, finalUrl }: { response: Response; finalUrl: string; } = await request(
                                                                                        ctx,
                                                                                        url,
                                                                                        {
        method,
        headers,
        ...(body === undefined ? {} : { body }),
        followRedirects: input.followRedirects !== false,
        maxRedirects: input.maxRedirects ?? 10,
        signal: controller.signal,
        mapError,
      },
                                                                                      );

      const status: number = response.status;
      const manualRedirect: boolean =
        input.followRedirects === false && status >= 300 && status < 400;
      if (!response.ok && !manualRedirect && input.failOnError !== false) {
        const snippet: string = await readSnippet(
                                        response,
                                        4096,
                                        mapError,
                                      );
        const base: string = [
                               `HTTP ${status}`,
                               response.statusText,
                               `for ${finalUrl}`,
                             ].join(" ");
        throw new FsError(snippet.length > 0 ? `${base}: ${snippet}` : base, "io");
      }

      const checksum: Checksum | undefined = input.checksum === undefined ? undefined : parseChecksum(input.checksum);
      const metadata: { url: string; status: number; statusText: string; headers: { [k: string]: string; }; method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD"; output: string | null; } = {
        url: finalUrl,
        status,
        statusText: response.statusText,
        headers: Object.fromEntries(response.headers.entries()),
        method,
        output: input.output ?? null,
      };

      if (input.output !== undefined) {
        const target: ResolvedTarget = await ctx.sandbox.resolveForCreate(input.output);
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
          `Downloaded ${downloaded.bytes} bytes to ${input.output}\n`,
          {
            ...metadata,
            bytes: downloaded.bytes,
            sha256: downloaded.sha256,
            checksum: downloaded.checksum,
          },
        );
      }

      const collected: Collected = await collectBody(
                                           response,
                                           input.maxBytes,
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
    } catch (error: unknown) {
      throw mapError(error);
    } finally {
      clearTimeout(timer);
      ctx.signal.removeEventListener("abort", forwardAbort);
    }
  },
};

interface RequestOptions {
  method: string;
  headers: Record<string, string>;
  body?: string;
  followRedirects: boolean;
  maxRedirects: number;
  signal: AbortSignal;
  mapError: (error: unknown) => FsError;
}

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
    const location: string | null = response.headers.get("location");
    if (response.status < 300 || response.status >= 400 || location === null) {
      return { response, finalUrl: current.toString() };
    }
    if (redirects >= options.maxRedirects) {
      /* v8 ignore next -- a 3xx response always carries a body stream */
      await response.body?.cancel().catch(() : undefined => undefined);
      throw new FsError(`Too many redirects (max ${options.maxRedirects}).`, "io");
    }

    /* v8 ignore next -- a 3xx response always carries a body stream */
    await response.body?.cancel().catch(() : undefined => undefined);
    let next: URL;
    try {
      next = parseUrl(new URL(location, current).toString());
    } catch (error: unknown) {
      throw options.mapError(error);
    }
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
    if (response.status === 301 || response.status === 302) {
      if (method === "POST") {
        method = "GET";
        body = undefined;
      }
    }
  }
}

interface Collected {
  body: Buffer;
  sha256: string;
  checksum: string | undefined;
}

interface Downloaded extends Collected {
  bytes: number;
}

async function collectBody(
  response: Response,
  maxBytes: number | undefined,
  checksum: Checksum | undefined,
  mapError: (error: unknown) => FsError,
): Promise<Collected> {
  const chunks: Buffer[] = [];
  let total: number = 0;
  const hashers: { update: (chunk: Buffer) => void; digests: () => { sha256: string; checksum: string | undefined; }; } = makeHashers(checksum);
  for await (const chunk of (((bodyChunks(response, mapError) as unknown as AsyncIterable<Buffer<ArrayBufferLike>>) as unknown as AsyncIterable<Buffer<ArrayBufferLike>>) as unknown as AsyncIterable<Buffer<ArrayBufferLike>>)) {
    total += chunk.length;
    if (maxBytes !== undefined && total > maxBytes) {
      throw new FsError(`Response exceeded maxBytes (${maxBytes}).`, "invalid");
    }
    hashers.update(chunk);
    chunks.push(chunk);
  }
  return { body: Buffer.concat(chunks), ...hashers.digests() };
}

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
    for await (const chunk of (((bodyChunks(response, mapError) as unknown as AsyncIterable<Buffer<ArrayBufferLike>>) as unknown as AsyncIterable<Buffer<ArrayBufferLike>>) as unknown as AsyncIterable<Buffer<ArrayBufferLike>>)) {
      bytes += chunk.length;
      if (maxBytes !== undefined && bytes > maxBytes) {
        throw new FsError(`Response exceeded maxBytes (${maxBytes}).`, "invalid");
      }
      hashers.update(chunk);
      await writeChunkFully(handle, chunk);
    }
    await handle.close();
    handle = undefined;
    const digests: { sha256: string; checksum: string | undefined; } = hashers.digests();
    await fs.rename(temp, full);
    return { body: Buffer.alloc(0), bytes, ...digests };
  } catch (error: unknown) {
    /* v8 ignore next -- cleanup failures must not mask the original error */
    await handle?.close().catch(() : undefined => undefined);
    /* v8 ignore next -- cleanup failures must not mask the original error */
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

function makeHashers(checksum: Checksum | undefined): {
  update: (chunk: Buffer) => void;
  digests: () => { sha256: string; checksum: string | undefined };
} {
  const sha256: crypto.Hash = crypto.createHash("sha256");
  const other: crypto.Hash | undefined =
    checksum === undefined || checksum.algorithm === "sha256"
      ? undefined
      : crypto.createHash(checksum.algorithm);
  return {
    update(chunk: Buffer<ArrayBufferLike>) : void {
      sha256.update(chunk);
      other?.update(chunk);
    },
    digests() : { sha256: string; checksum: string | undefined; } {
      const sha256Hex: string = sha256.digest("hex");
      const actual: string | undefined = checksum === undefined ? undefined : other === undefined ? sha256Hex : other.digest("hex");
      if (checksum !== undefined && actual !== checksum.digest) {
        throw new FsError(
          `Checksum mismatch: expected ${checksum.algorithm}:${checksum.digest}, got ${checksum.algorithm}:${actual}.`,
          "checksum",
        );
      }
      return { sha256: sha256Hex, checksum: actual };
    },
  };
}

async function* bodyChunks(
  response: Response,
  mapError: (error: unknown) => FsError,
): AsyncGenerator<Buffer> {
  if (response.body === null) return;
  // eslint-disable-next-line n/no-unsupported-features/node-builtins -- stable since Node 22.17, inside our >=22.22.2 floor
  const stream: Readable = Readable.fromWeb(response.body as never);
  try {
    for await (const chunk of stream) {
      /* v8 ignore next -- Readable.fromWeb yields Buffers */
      yield Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
    }
  } catch (error: unknown) {
    throw mapError(error);
  }
}

async function readSnippet(
  response: Response,
  limit: number,
  mapError: (error: unknown) => FsError,
): Promise<string> {
  const chunks: Buffer[] = [];
  let total: number = 0;
  for await (const chunk of (((bodyChunks(response, mapError) as unknown as AsyncIterable<Buffer<ArrayBufferLike>>) as unknown as AsyncIterable<Buffer<ArrayBufferLike>>) as unknown as AsyncIterable<Buffer<ArrayBufferLike>>)) {
    chunks.push(chunk);
    total += chunk.length;
    if (total >= limit) break;
  }
  return Buffer.concat(chunks).subarray(0, limit).toString("utf8").trim();
}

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

function parseChecksum(value: string): Checksum {
  const match: RegExpExecArray | null = /^(?:(md5|sha1|sha256|sha512):)?([0-9a-fA-F]+)$/.exec(value.trim());
  if (match === null) {
    throw new FsError(`Invalid checksum: "${value}" (use <algorithm>:<hex>).`, "invalid");
  }
  return {
    algorithm: (match[1] ?? "sha256") as Algorithm,
    digest: (match[2] as string).toLowerCase(),
  };
}
