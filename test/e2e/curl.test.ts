/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import * as crypto from "node:crypto";
import * as fs from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import * as path from "node:path";
import type { FsError } from "../../src/core/errors.js";
import { Sandbox } from "../../src/core/sandbox.js";
import { curlTool } from "../../src/tools/curl.js";
import { pipeTool } from "../../src/tools/pipe.js";
import { makeRoot, runSpec } from "../helpers.js";

let server: Server;
let base: string;
const bodies: Map<string, string> = new Map<string, string>();

const roots: string[] = [];
const cleanups: Array<() => void> = [];

beforeAll(async () : Promise<void> => {
  server = createServer((request: IncomingMessage, response: ServerResponse<IncomingMessage> & { req: IncomingMessage; }) : void => {
    route(request, response);
  });
  await new Promise<void>((resolve: (value: void | PromiseLike<void>) => void) : Server<typeof IncomingMessage, typeof ServerResponse> => server.listen(
                                                                                                                                            0,
                                                                                                                                            "127.0.0.1",
                                                                                                                                            resolve),
                                                                                                                                          );
  const address: string | AddressInfo | null = server.address();
  if (address === null || typeof address === "string") throw new Error("no server address");
  base = `http://127.0.0.1:${address.port}`;
});

afterAll(async () : Promise<void> => {
  await new Promise<void>((resolve: (value: void | PromiseLike<void>) => void, reject: (reason?: unknown) => void) : Server<typeof IncomingMessage, typeof ServerResponse> =>
    server.close((error: Error | undefined) : void => (error ? reject(error) : resolve())),
  );
});

afterEach(async () : Promise<void> => {
  for (const cleanup of (cleanups.splice(0) as unknown as Iterable<() => void>)) cleanup();
  for (const root of (roots.splice(0) as unknown as Iterable<string>)) await fs.rm(root, { recursive: true, force: true });
  bodies.clear();
});

function route(request: IncomingMessage, response: ServerResponse): void {
  const url: URL = new URL(request.url ?? "/", "http://127.0.0.1");
  switch (url.pathname) {
    case "/text":
      response.writeHead(200, { "content-type": "text/plain", "x-test": "yes" });
      response.end("hello world\n");
      return;
    case "/json":
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ ok: true }));
      return;
    case "/binary":
      response.writeHead(200, { "content-type": "application/octet-stream" });
      response.end(Buffer.from([
                                 0x00,
                                 0x01,
                                 0xff,
                                 0xfe,
                               ]));
      return;
    case "/redirect":
      response.writeHead(302, { location: "/text" });
      response.end();
      return;
    case "/redirect-303":
      response.writeHead(303, { location: "/text" });
      response.end();
      return;
    case "/loop":
      response.writeHead(302, { location: "/loop" });
      response.end();
      return;
    case "/bad-scheme":
      response.writeHead(302, { location: "ftp://example.com/file" });
      response.end();
      return;
    case "/notfound":
      response.writeHead(404, { "content-type": "text/plain" });
      response.end("nope\n");
      return;
    case "/notfound-empty":
      response.writeHead(404);
      response.end();
      return;
    case "/notfound-big":
      response.writeHead(404, { "content-type": "text/plain" });
      response.end("x".repeat(5000));
      return;
    case "/broken":
      response.writeHead(200, { "content-type": "text/plain", "content-length": "100" });
      response.flushHeaders();
      response.write("partial");
      setTimeout(() : ServerResponse<IncomingMessage> => response.destroy(), 20);
      return;
    case "/big":
      response.writeHead(200, { "content-type": "text/plain" });
      response.end("0123456789".repeat(10));
      return;
    case "/echo": {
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
      return;
    }
    case "/slow":
      setTimeout(() : void => {
        response.writeHead(200, { "content-type": "text/plain" });
        response.end("slow\n");
      }, 400);
      return;
    default:
      response.writeHead(200, { "content-type": "text/plain" });
      response.end("head\n");
  }
}

async function setup(): Promise<{ root: string; sb: Sandbox; }> {
  const root: string = await makeRoot("fs-curl-");
  roots.push(root);
  return { root, sb: await Sandbox.create(root) };
}

async function run(
  input: Record<string, unknown>,
): Promise<{ root: string } & Awaited<ReturnType<typeof runSpec>>> {
  const { root, sb }: { root: string; sb: Sandbox; } = await setup();
  const result: RunSpecResult<{ timeoutMs?: number; method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD"; headers?: { [x: string]: string; }; body?: string; json?: unknown; output?: string; checksum?: string; maxBytes?: number; failOnError?: boolean; followRedirects?: boolean; maxRedirects?: number; url: string; }> = await runSpec(
                                                                                                                                                                                                                                                                                                                                                curlTool,
                                                                                                                                                                                                                                                                                                                                                input,
                                                                                                                                                                                                                                                                                                                                                sb,
                                                                                                                                                                                                                                                                                                                                              );
  return { root, ...result };
}

describe("curl", () : void => {
  it("fetches text, json and binary bodies", async () : Promise<void> => {
    const text: { root: string; } & RunSpecResult<unknown> = await run({ url: `${base}/text` });
    expect(text.result.stdout.toString()).toBe("hello world\n");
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

    const json: { root: string; } & RunSpecResult<unknown> = await run({ url: `${base}/json` });
    expect(JSON.parse(json.result.stdout.toString())).toEqual({ ok: true });

    const binary: { root: string; } & RunSpecResult<unknown> = await run({ url: `${base}/binary` });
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
  });

  it("downloads to a file atomically with checksum verification", async () : Promise<void> => {
    const digest: string = crypto.createHash("sha256").update("hello world\n").digest("hex");
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "downloads"));
    const download: RunSpecResult<{ timeoutMs?: number; method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD"; headers?: { [x: string]: string; }; body?: string; json?: unknown; output?: string; checksum?: string; maxBytes?: number; failOnError?: boolean; followRedirects?: boolean; maxRedirects?: number; url: string; }> = await runSpec(
      curlTool,
      {
        url: `${base}/text`,
        output: "downloads/text.txt",
        checksum: `sha256:${digest}`,
      },
      sb,
    );
    expect(download.result.stdout.toString()).toContain("Downloaded 12 bytes");
    expect(await fs.readFile(path.join(root, "downloads/text.txt"), "utf8")).toBe("hello world\n");
    expect(download.result.metadata).toMatchObject({ bytes: 12, sha256: digest });

    const bare: RunSpecResult<{ timeoutMs?: number; method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD"; headers?: { [x: string]: string; }; body?: string; json?: unknown; output?: string; checksum?: string; maxBytes?: number; failOnError?: boolean; followRedirects?: boolean; maxRedirects?: number; url: string; }> = await runSpec(
      curlTool,
      {
        url: `${base}/text`,
        output: "bare.txt",
        checksum: digest,
      },
      sb,
    );
    expect(bare.result.metadata.checksum).toBe(digest);
    expect(await fs.readFile(path.join(root, "bare.txt"), "utf8")).toBe("hello world\n");

    const md5: string = crypto.createHash("md5").update("hello world\n").digest("hex");
    const other: RunSpecResult<{ timeoutMs?: number; method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD"; headers?: { [x: string]: string; }; body?: string; json?: unknown; output?: string; checksum?: string; maxBytes?: number; failOnError?: boolean; followRedirects?: boolean; maxRedirects?: number; url: string; }> = await runSpec(
      curlTool,
      {
        url: `${base}/text`,
        output: "md5.txt",
        checksum: `md5:${md5}`,
      },
      sb,
    );
    expect(other.result.metadata.checksum).toBe(md5);

    await expect(
      runSpec(
        curlTool,
        {
          url: `${base}/text`,
          output: "mismatch.txt",
          checksum: "sha256:deadbeef",
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "checksum" });
    expect(await fs.readdir(root)).not.toContain("mismatch.txt");
  });

  it("leaves no temp files behind when a download fails", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "out"));
    await expect(
      runSpec(
        curlTool,
        {
          url: `${base}/big`,
          output: "out/big.txt",
          maxBytes: 5,
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(await fs.readdir(path.join(root, "out"))).toEqual([]);
  });

  it("follows redirects, rewrites 303, and bounds redirect loops", async () : Promise<void> => {
    const followed: { root: string; } & RunSpecResult<unknown> = await run({ url: `${base}/redirect` });
    expect(followed.result.stdout.toString()).toBe("hello world\n");
    expect(followed.result.metadata.url).toBe(`${base}/text`);
    expect(followed.requests.map((request: PermissionAssertInput) : string | undefined => request.resources[0])).toEqual([
      `${base}/redirect`,
      `${base}/text`,
    ]);

    const posted: { root: string; } & RunSpecResult<unknown> = await run({
      url: `${base}/redirect-303`,
      method: "POST",
      body: "payload",
    });
    expect(posted.result.stdout.toString()).toBe("hello world\n");

    await expect(
      run({ url: `${base}/loop`, maxRedirects: 2 }),
    ).rejects.toMatchObject({ code: "io" });

    const manual: { root: string; } & RunSpecResult<unknown> = await run({ url: `${base}/redirect`, followRedirects: false });
    expect(manual.result.metadata.status).toBe(302);
    expect((manual.result.metadata.headers as Record<string, string>).location).toBe("/text");

    await expect(run({ url: `${base}/bad-scheme` })).rejects.toMatchObject({
      code: "unsupported",
    });

    await expect(run({ url: `${base}/loop`, maxRedirects: 0 })).rejects.toMatchObject({
      code: "io",
    });
  });

  it("sends text and JSON request bodies", async () : Promise<void> => {
    const text: { root: string; } & RunSpecResult<unknown> = await run({
      url: `${base}/echo`,
      method: "POST",
      body: "raw",
    });
    const textPayload: Record<string, unknown> = JSON.parse(text.result.stdout.toString()) as Record<string, unknown>;
    expect(textPayload).toMatchObject({ method: "POST", body: "raw" });

    const json: { root: string; } & RunSpecResult<unknown> = await run({
      url: `${base}/echo`,
      method: "PUT",
      json: { hello: "world" },
      headers: { "x-custom": "1" },
    });
    expect(JSON.parse(json.result.stdout.toString())).toMatchObject({
      method: "PUT",
      body: JSON.stringify({ hello: "world" }),
      contentType: "application/json",
    });

    const custom: { root: string; } & RunSpecResult<unknown> = await run({
      url: `${base}/echo`,
      method: "POST",
      json: [1, 2],
      headers: { "Content-Type": "application/vnd.test+json" },
    });
    expect(JSON.parse(custom.result.stdout.toString())).toMatchObject({
      contentType: "application/vnd.test+json",
    });

    await expect(run({
      url: `${base}/echo`,
      body: "x",
      json: {},
    })).rejects.toMatchObject({
      code: "invalid",
    });
    await expect(run({ url: `${base}/echo`, body: "x" })).rejects.toMatchObject({
      code: "invalid",
    });
    await expect(run({
      url: `${base}/echo`,
      method: "HEAD",
      json: {},
    })).rejects.toMatchObject({
      code: "invalid",
    });
  });

  it("honors failOnError, maxBytes, HEAD and status metadata", async () : Promise<void> => {
    await expect(run({ url: `${base}/notfound` })).rejects.toMatchObject({ code: "io" });

    const empty: FsError | ({ root: string; } & RunSpecResult<unknown>) = await run({ url: `${base}/notfound-empty` }).catch((error: FsError) : FsError => error);
    expect(empty.message).toBe(`HTTP 404 Not Found for ${base}/notfound-empty`);

    const big: FsError | ({ root: string; } & RunSpecResult<unknown>) = await run({ url: `${base}/notfound-big` }).catch((error: FsError) : FsError => error);
    expect(big.message).toContain("x".repeat(100));
    expect(big.message.length).toBeLessThan(5000);

    await expect(run({ url: `${base}/broken` })).rejects.toMatchObject({ code: "io" });

    await expect(
      run({ url: `${base}/text`, output: "missing/text.txt" }),
    ).rejects.toMatchObject({ code: "not-found" });

    const ignored: { root: string; } & RunSpecResult<unknown> = await run({ url: `${base}/notfound`, failOnError: false });
    expect(ignored.result.metadata.status).toBe(404);
    expect(ignored.result.stdout.toString()).toBe("nope\n");

    await expect(run({ url: `${base}/big`, maxBytes: 5 })).rejects.toMatchObject({
      code: "invalid",
    });

    const head: { root: string; } & RunSpecResult<unknown> = await run({ url: `${base}/text`, method: "HEAD" });
    expect(head.result.stdout.length).toBe(0);
  });

  it("rejects bad URLs, schemes and checksums", async () : Promise<void> => {
    await expect(run({ url: "not a url" })).rejects.toMatchObject({ code: "invalid" });
    await expect(run({ url: "ftp://example.com/file" })).rejects.toMatchObject({
      code: "unsupported",
    });
    await expect(
      run({ url: `${base}/text`, checksum: "sha256:zzzz" }),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(run({ url: `${base}/text`, checksum: "sha256" })).rejects.toMatchObject({
      code: "invalid",
    });
  });

  it("times out, aborts, and maps connection failures", async () : Promise<void> => {
    await expect(run({ url: `${base}/slow`, timeoutMs: 100 })).rejects.toMatchObject({
      code: "interrupted",
    });

    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const controller: AbortController = new AbortController();
    setTimeout(() : void => controller.abort(), 50);
    await expect(
      runSpec(
        curlTool,
        { url: `${base}/slow`, timeoutMs: 5_000 },
        sb,
        {
        signal: controller.signal,
      },
      ),
    ).rejects.toMatchObject({ code: "interrupted" });

    const aborted: AbortController = new AbortController();
    aborted.abort();
    await expect(
      runSpec(
        curlTool,
        { url: `${base}/text` },
        sb,
        { signal: aborted.signal },
      ),
    ).rejects.toMatchObject({ code: "interrupted" });

    await expect(run({ url: "http://127.0.0.1:1/" })).rejects.toMatchObject({ code: "io" });
  });

  it("propagates permission denials", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    await expect(
      runSpec(
        curlTool,
        { url: `${base}/text` },
        sb,
        { deny: true },
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("works as a pipe source", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const result: RunSpecResult<{ input?: string; output?: string; append?: boolean; stages: { args?: { [x: string]: unknown; }; tool: string; }[]; }> = await runSpec(
      pipeTool,
      {
        stages: [
          { tool: "curl", args: { url: `${base}/text` } },
          { tool: "grep", args: { pattern: "hello" } },
          { tool: "wc", args: { lines: true } },
        ],
      },
      sb,
    );
    expect(result.result.stdout.toString().trim()).toBe("1");
    expect(
      result.requests.some(
        (request: PermissionAssertInput) : boolean => request.action === "webfetch" && request.resources[0] === `${base}/text`,
      ),
    ).toBe(true);
    expect(
      result.requests.some((request: PermissionAssertInput) : boolean => request.action === "fs_curl"),
    ).toBe(false);
  });
});
