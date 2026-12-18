import { type CurlRun, echoJson, fails, payload, rejectionMessage, run, runIn, setup, type UrlBuilder } from "./curl-support-run.js";
import { magic0, magic1, magic100, magic2, magic404, magic5, magic50, magic5000 } from "../magic-numbers.js";
import { namedKey169, namedKey30 } from "../named-keys.js";
import { runSpec, type RunSpecResult } from "../helpers.js";
import { expect } from "vitest";
import type { PermissionAssertInput } from "../../src/core/permissions.js";
import { pipeTool } from "../../src/tools/pipe.js";
import type { Sandbox } from "../../src/core/sandbox.js";

/**
 * Runs the request body checks.
 *
 * @param url - Fixture URL builder.
 */
const bodiesCase = async (url: (UrlBuilder)): ((Promise<void>)) => {
  expect((await echoJson((url), ({ body: "raw", method: "POST" })))).toMatchObject(({ body: "raw", method: "POST" }));
  expect((await echoJson((url), ({ headers: { [namedKey169]: "1" }, json: { hello: "world" }, method: "PUT" })))).toMatchObject(({
    body: JSON.stringify(({ hello: "world" })),
    contentType: "application/json",
    method: "PUT",
  }));
  expect((await echoJson((url), ({ headers: { [namedKey30]: "application/vnd.test+json" }, json: [magic1, magic2], method: "POST" })))).toMatchObject(({
    contentType: "application/vnd.test+json",
  }));
  await fails((run(({ body: "x", json: {}, url: url(("/echo")) }))), ("invalid"));
  await fails((run(({ body: "x", url: url(("/echo")) }))), ("invalid"));
  await fails((run(({ json: {}, method: "HEAD", url: url(("/echo")) }))), ("invalid"));
};

/**
 * Runs the status and metadata checks.
 *
 * @param url - Fixture URL builder.
 */
const statusCase = async (url: (UrlBuilder)): ((Promise<void>)) => {
  await fails((run(({ url: url(("/notfound")) }))), ("io"));
  const emptyMessage: string = await rejectionMessage((run(({ url: url(("/notfound-empty")) }))));
  expect((emptyMessage)).toBe((`HTTP 404 Not Found for ${url(("/notfound-empty"))}`));
  const bigMessage: string = await rejectionMessage((run(({ url: url(("/notfound-big")) }))));
  expect((bigMessage)).toContain(("x".repeat((magic100))));
  expect((bigMessage.length)).toBeLessThan((magic5000));
  await fails((run(({ url: url(("/broken")) }))), ("io"));
  await fails((run(({ output: "missing/text.txt", url: url(("/text")) }))), ("not-found"));
  const ignored: CurlRun = await run(({ failOnError: false, url: url(("/notfound")) }));
  expect((ignored.result.metadata.status)).toBe((magic404));
  expect((payload((ignored)))).toBe(("nope\n"));
  await fails((run(({ maxBytes: magic5, url: url(("/big")) }))), ("invalid"));
  const head: CurlRun = await run(({ method: "HEAD", url: url(("/text")) }));
  expect((head.result.stdout.length)).toBe((magic0));
};

/**
 * Runs the URL, scheme and checksum validation checks.
 *
 * @param url - Fixture URL builder.
 */
const validationCase = async (url: (UrlBuilder)): ((Promise<void>)) => {
  await fails((run(({ url: "not a url" }))), ("invalid"));
  await fails((run(({ url: "ftp://example.com/file" }))), ("unsupported"));
  await fails((run(({ checksum: "sha256:zzzz", url: url(("/text")) }))), ("invalid"));
  await fails((run(({ checksum: "sha256", url: url(("/text")) }))), ("invalid"));
};

/**
 * Runs the timeout, abort and connection failure checks.
 *
 * @param url - Fixture URL builder.
 */
const timeoutCase = async (url: (UrlBuilder)): ((Promise<void>)) => {
  await fails((run(({ timeoutMs: magic100, url: url(("/slow")) }))), ("interrupted"));
  const { sb }: { root: string; sb: Sandbox } = await setup();
  const controller: AbortController = new AbortController();
  setTimeout((() : ((void)) => { controller.abort(); }), (magic50));
  await fails((runIn((sb), ({ timeoutMs: magic5000, url: url(("/slow")) }), ({ signal: controller.signal }))), ("interrupted"));
  await fails((runIn((sb), ({ url: url(("/text")) }), ({ signal: AbortSignal.abort() }))), ("interrupted"));
  await fails((run(({ url: "http://127.0.0.1:1/" }))), ("io"));
};

/**
 * Runs the permission denial propagation check.
 *
 * @param url - Fixture URL builder.
 */
const permissionCase = async (url: (UrlBuilder)): ((Promise<void>)) => {
  const { sb }: { root: string; sb: Sandbox } = await setup();
  await expect((runIn((sb), ({ url: url(("/text")) }), ({ deny: true })))).rejects.toThrow((/permission denied/u));
};

/**
 * Runs the pipe source check.
 *
 * @param url - Fixture URL builder.
 */
const pipeCase = async (url: (UrlBuilder)): ((Promise<void>)) => {
  const { sb }: { root: string; sb: Sandbox } = await setup();
  const stages: readonly { args: Record<string, unknown>; tool: string; }[] = [
    { args: { url: url(("/text")) }, tool: "curl" },
    { args: { pattern: "hello" }, tool: "grep" },
    { args: { lines: true }, tool: "wc" },
  ];
  const result: RunSpecResult<unknown> = await runSpec((pipeTool), ({ stages }), (sb));
  expect((payload((result)).trim())).toBe(("1"));
  expect(
    (result.requests.some(
      ((request: (PermissionAssertInput)) : ((boolean)) => request.action === "webfetch" && request.resources[magic0] === url(("/text"))),
    )),
  ).toBe((true));
  expect(
    (result.requests.some(((request: (PermissionAssertInput)) : ((boolean)) => request.action === "fs_curl"))),
  ).toBe((false));
};

/**
 * Builds the request-focused curl cases.
 *
 * @param url - Fixture URL builder.
 * @returns Named async test bodies.
 */
export const requestCases = (url: (UrlBuilder)): ((readonly (readonly [string, () => ((Promise<void>))])[])) => [
    ["sends text and JSON request bodies", async () : ((Promise<void>)) => await bodiesCase((url))],
    ["honors failOnError, maxBytes, HEAD and status metadata", async () : ((Promise<void>)) => await statusCase((url))],
    ["rejects bad URLs, schemes and checksums", async () : ((Promise<void>)) => await validationCase((url))],
    ["times out, aborts, and maps connection failures", async () : ((Promise<void>)) => await timeoutCase((url))],
    ["propagates permission denials", async () : ((Promise<void>)) => await permissionCase((url))],
    ["works as a pipe source", async () : ((Promise<void>)) => await pipeCase((url))],
  ];
