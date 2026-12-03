import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as crypto from "node:crypto";
import * as fs from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import * as path from "node:path";
import type { FsError } from "../../src/core/errors.js";
import type { PermissionAssertInput } from "../../src/core/permissions.js";
import type { Sandbox } from "../../src/core/sandbox.js";
import { curlTool } from "../../src/tools/curl.js";
import { pipeTool } from "../../src/tools/pipe.js";
import { makeSandbox, type RunSpecOptions, runSpec, type RunSpecResult } from "../helpers.js";

let server: Server;
let base: string;
const bodies: Map<string, string> = new Map<string, string>();

beforeAll(async () : Promise<void> => {
  server = createServer((request: IncomingMessage, response: ServerResponse) : void => {
    route(request, response);
  });
  await new Promise<void>((resolve: () => void) : void => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const address: AddressInfo | string | null = server.address();
  if (address === null || typeof address === "string") throw new Error("no server address");
  base = `http://127.0.0.1:${address.port}`;
});

afterAll(async () : Promise<void> => {
  await new Promise<void>((resolve: () => void, reject: (reason?: unknown) => void) : void => {
    server.close((error: Error | undefined) : void => {
      if (error) reject(error);
      else resolve();
    });
  });
});

type Handler = (request: IncomingMessage, response: ServerResponse) => void;

interface Reply {
  readonly status: number;
  readonly headers?: Record<string, string>;
  readonly body?: string | Buffer;
}

const REPLIES: Readonly<Record<string, Reply>> = {
  "/text": { status: 200, headers: { "content-type": "text/plain", "x-test": "yes" }, body: "hello world\n" },
  "/json": { status: 200, headers: { "content-type": "application/json" }, body: JSON.stringify({ ok: true }) },
  "/binary": { status: 200, headers: { "content-type": "application/octet-stream" }, body: Buffer.from([
    0x00,
    0x01,
    0xff,
    0xfe,
  ]) },
  "/redirect": { headers: { location: "/text" }, status: 302 },
  "/redirect-303": { status: 303, headers: { location: "/text" } },
  "/loop": { headers: { location: "/loop" }, status: 302 },
  "/bad-scheme": { status: 302, headers: { location: "ftp://example.com/file" } },
  "/bad-location": { status: 302, headers: { location: "http://[bad" } },
  "/notfound": { status: 404, headers: { "content-type": "text/plain" }, body: "nope\n" },
  "/notfound-empty": { status: 404 },
  "/notfound-big": { status: 404, headers: { "content-type": "text/plain" }, body: "x".repeat(5000) },
  "/big": { status: 200, headers: { "content-type": "text/plain" }, body: "0123456789".repeat(10) },
};

const CUSTOM: Readonly<Record<string, Handler>> = {
  "/broken": (_request: IncomingMessage, response: ServerResponse) : void => {
    response.writeHead(200, { "content-type": "text/plain", "content-length": "100" });
    response.flushHeaders();
    response.write("partial");
    setTimeout(() : ServerResponse<IncomingMessage> => response.destroy(), 20);
  },
  "/echo": (request: IncomingMessage, response: ServerResponse) : void => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) : number => chunks.push(chunk));
    request.on("end", () : void => {
      bodies.set("echo", Buffer.concat(chunks).toString("utf8"));
      response.writeHead(200, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          method: request.method,
          body: bodies.get("echo"),
          contentType: request.headers["content-type"] ?? null,
        }),
      );
    });
  },
  "/slow": (_request: IncomingMessage, response: ServerResponse) : void => {
    setTimeout(() : void => {
      response.writeHead(200, { "content-type": "text/plain" });
      response.end("slow\n");
    }, 400);
  },
};

/**
 * Dispatches a request to its fixed or custom route handler.
 *
 * @param request - Incoming request.
 * @param response - Response to complete.
 */
const route: Handler = (request: IncomingMessage, response: ServerResponse): void => {
  const pathname: string = new URL(request.url ?? "/", "http://127.0.0.1").pathname;
  const reply: Reply | undefined = REPLIES[pathname];
  if (reply !== undefined) {
    response.writeHead(reply.status, reply.headers);
    response.end(reply.body);
    return;
  }
  const custom: Handler | undefined = CUSTOM[pathname];
  if (custom !== undefined) {
    custom(request, response);
    return;
  }
  response.writeHead(200, { "content-type": "text/plain" });
  response.end("head\n");
};

/**
 * Creates an empty sandbox.
 *
 * @returns The sandbox root and handle.
 */
function setup(): Promise<{ root: string; sb: Sandbox }> {
  return makeSandbox("fs-curl-");
}

type CurlRun = { root: string } & RunSpecResult<unknown>;

/**
 * Runs the curl tool in a fresh sandbox.
 *
 * @param input - Tool input.
 * @returns The completed run and its root.
 */
async function run(input: Record<string, unknown>): Promise<CurlRun> {
  const made: { root: string; sb: Sandbox } = await setup();
  const result: RunSpecResult<unknown> = await runSpec(curlTool, input, made.sb);
  return { root: made.root, ...result };
}

/**
 * Runs the curl tool in a given sandbox.
 *
 * @param sb - Sandbox to use.
 * @param input - Tool input.
 * @param options - Run options.
 * @returns The completed run.
 */
const runIn = (sb: Sandbox, input: Record<string, unknown>, options: RunSpecOptions = {}): Promise<RunSpecResult<unknown>> =>
  runSpec(curlTool, input, sb, options);

/**
 * Returns a result's stdout as text.
 *
 * @param result - Completed tool run.
 * @returns The decoded standard output.
 */
const payload = (result: RunSpecResult<unknown>): string => result.result.stdout.toString();

/**
 * Asserts that a promise rejects with the given error code.
 *
 * @param promise - Promise expected to reject.
 * @param code - Expected error code.
 */
const fails = async (promise: Promise<unknown>, code: string): Promise<void> => {
  await expect(promise).rejects.toMatchObject({ code });
};

/**
 * Sends an echo request and returns its JSON response.
 *
 * @param input - Extra request fields.
 * @returns The parsed response body.
 */
const echoJson = async (input: Record<string, unknown>): Promise<Record<string, unknown>> => {
  const result: CurlRun = await run({ url: `${base}/echo`, ...input });
  return JSON.parse(payload(result)) as Record<string, unknown>;
};

const CASES: readonly (readonly [string, () => Promise<void>])[] = [
  ["fetches text, json and binary bodies", async () : Promise<void> => {
    const text: CurlRun = await run({ url: `${base}/text` });
    expect(payload(text)).toBe("hello world\n");
    expect(text.result.metadata).toMatchObject({
      status: 200,
      url: `${base}/text`,
      bytes: 12,
      output: null,
    });
    expect((text.result.metadata.headers as Record<string, string>)["x-test"]).toBe("yes");
    expect(text.requests[0]).toMatchObject({
      action: "webfetch",
      resources: [`${base}/text`],
    });
    const json: CurlRun = await run({ url: `${base}/json` });
    expect(JSON.parse(payload(json))).toEqual({ ok: true });
    const binary: CurlRun = await run({ url: `${base}/binary` });
    expect([...binary.result.stdout]).toEqual([
      0x00,
      0x01,
      0xff,
      0xfe,
    ]);
    expect(binary.result.metadata.sha256).toBe(
      crypto.createHash("sha256").update(Buffer.from([
        0x00,
        0x01,
        0xff,
        0xfe,
      ])).digest("hex"),
    );
  }],
  ["downloads to a file atomically with checksum verification", async () : Promise<void> => {
    const digest: string = crypto.createHash("sha256").update("hello world\n").digest("hex");
    const { root, sb }: { root: string; sb: Sandbox } = await setup();
    await fs.mkdir(path.join(root, "downloads"));
    const saved: RunSpecResult<unknown> = await runIn(sb, {
      url: `${base}/text`,
      output: "downloads/text.txt",
      checksum: `sha256:${digest}`,
    });
    expect(payload(saved)).toContain("Downloaded 12 bytes");
    expect(await fs.readFile(path.join(root, "downloads/text.txt"), "utf8")).toBe("hello world\n");
    expect(saved.result.metadata).toMatchObject({ bytes: 12, sha256: digest });
    const md5: string = crypto.createHash("md5").update("hello world\n").digest("hex");
    const extras: readonly (readonly [string, string, string])[] = [
      ["bare.txt", digest, digest],
      ["md5.txt", `md5:${md5}`, md5],
    ];
    for (const [file, checksum, expected] of extras) {
      const extra: RunSpecResult<unknown> = await runIn(sb, { url: `${base}/text`, output: file, checksum });
      expect(extra.result.metadata.checksum).toBe(expected);
      expect(await fs.readFile(path.join(root, file), "utf8")).toBe("hello world\n");
    }
    await fails(
      runIn(sb, {
        url: `${base}/text`,
        output: "mismatch.txt",
        checksum: "sha256:deadbeef",
      }),
      "checksum",
    );
    expect(await fs.readdir(root)).not.toContain("mismatch.txt");
  }],
  ["leaves no temp files behind when a download fails", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox } = await setup();
    await fs.mkdir(path.join(root, "out"));
    await fails(
      runIn(sb, {
        url: `${base}/big`,
        output: "out/big.txt",
        maxBytes: 5,
      }),
      "invalid",
    );
    expect(await fs.readdir(path.join(root, "out"))).toEqual([]);
  }],
  ["follows redirects, rewrites 303, and bounds redirect loops", async () : Promise<void> => {
    const followed: CurlRun = await run({ url: `${base}/redirect` });
    expect(payload(followed)).toBe("hello world\n");
    expect(followed.result.metadata.url).toBe(`${base}/text`);
    expect(followed.requests.map((request: PermissionAssertInput) : string | undefined => request.resources[0])).toEqual([
      `${base}/redirect`,
      `${base}/text`,
    ]);
    const posted: CurlRun = await run({
      url: `${base}/redirect-303`,
      method: "POST",
      body: "payload",
    });
    expect(payload(posted)).toBe("hello world\n");
    await fails(run({ url: `${base}/loop`, maxRedirects: 2 }), "io");
    const manual: CurlRun = await run({ url: `${base}/redirect`, followRedirects: false });
    expect(manual.result.metadata.status).toBe(302);
    expect((manual.result.metadata.headers as Record<string, string>).location).toBe("/text");
    await fails(run({ url: `${base}/bad-scheme` }), "unsupported");
    await fails(run({ url: `${base}/bad-location` }), "io");
    await fails(run({ url: `${base}/loop`, maxRedirects: 0 }), "io");
  }],
  ["sends text and JSON request bodies", async () : Promise<void> => {
    expect(await echoJson({ method: "POST", body: "raw" })).toMatchObject({ method: "POST", body: "raw" });
    expect(await echoJson({ method: "PUT", json: { hello: "world" }, headers: { "x-custom": "1" } })).toMatchObject({
      method: "PUT",
      body: JSON.stringify({ hello: "world" }),
      contentType: "application/json",
    });
    expect(await echoJson({ method: "POST", json: [1, 2], headers: { "Content-Type": "application/vnd.test+json" } })).toMatchObject({
      contentType: "application/vnd.test+json",
    });
    await fails(run({ url: `${base}/echo`, body: "x", json: {} }), "invalid");
    await fails(run({ url: `${base}/echo`, body: "x" }), "invalid");
    await fails(run({ url: `${base}/echo`, method: "HEAD", json: {} }), "invalid");
  }],
  ["honors failOnError, maxBytes, HEAD and status metadata", async () : Promise<void> => {
    await fails(run({ url: `${base}/notfound` }), "io");
    const empty: FsError | CurlRun = await run({ url: `${base}/notfound-empty` }).catch((error: FsError) : FsError => error);
    expect((empty as FsError).message).toBe(`HTTP 404 Not Found for ${base}/notfound-empty`);
    const big: FsError | CurlRun = await run({ url: `${base}/notfound-big` }).catch((error: FsError) : FsError => error);
    expect((big as FsError).message).toContain("x".repeat(100));
    expect((big as FsError).message.length).toBeLessThan(5000);
    await fails(run({ url: `${base}/broken` }), "io");
    await fails(run({ url: `${base}/text`, output: "missing/text.txt" }), "not-found");
    const ignored: CurlRun = await run({ url: `${base}/notfound`, failOnError: false });
    expect(ignored.result.metadata.status).toBe(404);
    expect(payload(ignored)).toBe("nope\n");
    await fails(run({ url: `${base}/big`, maxBytes: 5 }), "invalid");
    const head: CurlRun = await run({ url: `${base}/text`, method: "HEAD" });
    expect(head.result.stdout.length).toBe(0);
  }],
  ["rejects bad URLs, schemes and checksums", async () : Promise<void> => {
    await fails(run({ url: "not a url" }), "invalid");
    await fails(run({ url: "ftp://example.com/file" }), "unsupported");
    await fails(run({ url: `${base}/text`, checksum: "sha256:zzzz" }), "invalid");
    await fails(run({ url: `${base}/text`, checksum: "sha256" }), "invalid");
  }],
  ["times out, aborts, and maps connection failures", async () : Promise<void> => {
    await fails(run({ url: `${base}/slow`, timeoutMs: 100 }), "interrupted");
    const { sb }: { root: string; sb: Sandbox } = await setup();
    const controller: AbortController = new AbortController();
    setTimeout(() : void => controller.abort(), 50);
    await fails(runIn(sb, { url: `${base}/slow`, timeoutMs: 5_000 }, { signal: controller.signal }), "interrupted");
    await fails(runIn(sb, { url: `${base}/text` }, { signal: AbortSignal.abort() }), "interrupted");
    await fails(run({ url: "http://127.0.0.1:1/" }), "io");
  }],
  ["propagates permission denials", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox } = await setup();
    await expect(runIn(sb, { url: `${base}/text` }, { deny: true })).rejects.toThrow(/permission denied/);
  }],
  ["works as a pipe source", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox } = await setup();
    const stages: readonly { tool: string; args: Record<string, unknown> }[] = [
      { tool: "curl", args: { url: `${base}/text` } },
      { tool: "grep", args: { pattern: "hello" } },
      { tool: "wc", args: { lines: true } },
    ];
    const result: RunSpecResult<unknown> = await runSpec(pipeTool, { stages }, sb);
    expect(payload(result).trim()).toBe("1");
    expect(
      result.requests.some(
        (request: PermissionAssertInput) : boolean => request.action === "webfetch" && request.resources[0] === `${base}/text`,
      ),
    ).toBe(true);
    expect(
      result.requests.some((request: PermissionAssertInput) : boolean => request.action === "fs_curl"),
    ).toBe(false);
  }],
];

describe("curl", () : void => {
  CASES.forEach(([name, body]): void => {
    it(name, body);
  });
});
