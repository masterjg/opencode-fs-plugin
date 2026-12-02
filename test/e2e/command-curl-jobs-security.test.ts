import { describe, expect, it, vi } from "vitest";
import { once } from "node:events";
import * as fs from "node:fs/promises";
import {
  createServer,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import * as net from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import type { RenderedResult } from "../../src/core/format.js";
import { JobManager, type JobStatus, type JobWait } from "../../src/core/jobs.js";
import { PermissionGate, type PermissionAssertInput } from "../../src/core/permissions.js";
import { RELAY_HELLO, RelayProtocolError, decodeDecisionRequest, encodeFrame } from "../../src/core/relay-protocol.js";
import { RelayControlServer } from "../../src/core/relay-control.js";
import { getRuntime, withRuntime } from "../../src/core/runtime.js";
import type { Sandbox } from "../../src/core/sandbox.js";
import { parseSchema } from "../../src/core/schema.js";
import type { ToolResult } from "../../src/core/types.js";
import { commandTool } from "../../src/tools/command.js";
import { curlTool, headersForRedirect, writeChunkFully } from "../../src/tools/curl.js";
import plugin from "../../src/index.js";
import {
  type FakeEditor,
  type FakeToolContext,
  makeOutside,
  makePluginHarness,
  makeRoot,
  makeSandbox,
  makeToolContext,
  pathExists,
  runSpec,
} from "../helpers.js";
import { encodeDecisionRequest } from "../relay-fixtures.js";
import { runtimeCleanups, runtimeRoots } from "../setup-runtime.js";

/** One tool registered by the loaded plugin. */
type EditorTool = FakeEditor["tools"][number];

/** Request details captured by a response fixture. */
interface Probe {
  method?: string;
  headers?: IncomingHttpHeaders;
  body?: string;
}

/**
 * Creates an empty request probe.
 *
 * @returns The probe record.
 */
function probeRecord(): Probe {
  return {};
}

/** Loopback HTTP fixture server and its request count. */
interface Fixture {
  url: string;
  hits: number;
}

/** A plugin harness whose tools are registered. */
interface Loaded {
  readonly root: string;
  readonly harness: ReturnType<typeof makePluginHarness>;
  readonly tools: readonly EditorTool[];
}

/** Cross-origin redirect lab: a source that bounces into a target. */
interface CrossLab {
  readonly sb: Sandbox;
  readonly source: Fixture;
  readonly target: Fixture;
}

/** Same-origin redirect lab: one server bouncing `/start` to `/capture`. */
interface SameLab {
  readonly sb: Sandbox;
  readonly fixture: Fixture;
}

/**
 * Creates and registers a temporary root for teardown.
 *
 * @param prefix - Temporary directory name prefix.
 * @returns The new root.
 */
async function temp(prefix: string): Promise<string> {
  const dir: string = await makeRoot(prefix);
  runtimeRoots().push(dir);
  return dir;
}

/**
 * Creates an empty sandbox with its root registered for teardown.
 *
 * @returns The root and its sandbox.
 */
async function setup(): Promise<{ root: string; sb: Sandbox }> {
  return makeSandbox("fs-security-");
}

/**
 * Creates an empty sandbox.
 *
 * @returns The sandbox.
 */
async function sandbox(): Promise<Sandbox> {
  return (await setup()).sb;
}

/**
 * Creates a temporary directory outside the sandbox with a secret file.
 *
 * @returns The outside directory and its secret file.
 */
async function outside(): Promise<{ dir: string; file: string }> {
  const value: { dir: string; file: string } = await makeOutside();
  runtimeRoots().push(value.dir);
  return value;
}

/**
 * Creates a chmodded target directory outside the sandbox.
 *
 * @returns The target directory.
 */
async function outsideTarget(): Promise<string> {
  const target: string = path.join((await outside()).dir, "target");
  await fs.mkdir(target);
  await fs.chmod(target, 0o755);
  return target;
}

/**
 * Links the canonical outside directory into the sandbox root.
 *
 * @param root - Sandbox root that receives the link.
 * @returns The canonical outside directory.
 */
async function outsideLink(root: string): Promise<string> {
  const real: string = await fs.realpath((await outside()).dir);
  await fs.symlink(real, path.join(root, "outside-link"), "dir");
  return real;
}

/**
 * Registers the plugin and returns its tools.
 *
 * @param harness - Plugin harness to activate.
 * @returns The registered tools.
 */
async function activate(harness: ReturnType<typeof makePluginHarness>): Promise<readonly EditorTool[]> {
  const cleanup: () => void = (await plugin.setup(harness.context as never)) as () => void;
  runtimeCleanups().push(cleanup);
  return harness.editor.tools;
}

/**
 * Registers the plugin on a fresh root and returns the harness.
 *
 * @param prefix - Root directory name prefix.
 * @param options - Plugin options.
 * @returns The root, harness and tools.
 */
async function loadPlugin(prefix: string, options: Record<string, unknown> = {}): Promise<Loaded> {
  const root: string = await temp(prefix);
  const harness: ReturnType<typeof makePluginHarness> = makePluginHarness(root, options);
  return { root, harness, tools: await activate(harness) };
}

/**
 * Finds one registered tool by name.
 *
 * @param tools - Registered tools.
 * @param name - Tool name.
 * @returns The matching tool.
 */
function toolNamed(tools: readonly EditorTool[], name: string): EditorTool {
  const found: EditorTool | undefined = tools.find((entry: EditorTool) : boolean => entry.name === name);
  if (found === undefined) throw new Error(`missing ${name} tool`);
  return found;
}

/**
 * Writes a plain-text 200 response.
 *
 * @param response - Response to complete.
 * @param body - Response body.
 */
function reply(response: ServerResponse, body: string): void {
  response.writeHead(200, { "content-type": "text/plain" });
  response.end(body);
}

/**
 * Records a request method, headers and body into a probe.
 *
 * @param probe - Record filled from the request.
 * @param request - Incoming request.
 */
function watch(probe: Probe, request: IncomingMessage): void {
  let body: string = "";
  probe.method = request.method;
  probe.headers = request.headers;
  probe.body = body;
  request.on("data", (chunk: Buffer) : void => {
    body += chunk.toString("utf8");
    probe.body = body;
  });
}

/**
 * Starts a fixture server on a loopback port.
 *
 * @param handler - Request handler.
 * @returns The fixture URL and hit count.
 */
async function serve(handler: (request: IncomingMessage, response: ServerResponse) => void): Promise<Fixture> {
  const fixture: Fixture = { url: "", hits: 0 };
  const server: Server<typeof IncomingMessage, typeof ServerResponse> = createServer(
    (request: IncomingMessage, response: ServerResponse) : void => {
      fixture.hits++;
      handler(request, response);
    },
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  runtimeCleanups().push(async () : Promise<void> => {
    server.close();
    await once(server, "close");
  });
  const address: string | net.AddressInfo | null = server.address();
  if (address === null || typeof address === "string") throw new Error("no HTTP fixture address");
  fixture.url = `http://127.0.0.1:${address.port}`;
  return fixture;
}

/**
 * Builds a handler that replies with a body, optionally probing the request.
 *
 * @param body - Response body.
 * @param probe - Optional request record.
 * @returns The request handler.
 */
function bodyHandler(body: string, probe?: Probe): (request: IncomingMessage, response: ServerResponse) => void {
  return (request: IncomingMessage, response: ServerResponse) : void => {
    if (probe === undefined) {
      reply(response, body);
      return;
    }
    watch(probe, request);
    request.on("end", () : void => reply(response, body));
  };
}

/**
 * Starts a 200 text/plain server, optionally probing the request.
 *
 * @param body - Response body.
 * @param probe - Optional request record.
 * @returns The fixture.
 */
async function textServer(body: string, probe?: Probe): Promise<Fixture> {
  return serve(bodyHandler(body, probe));
}

/**
 * Starts a server that answers every request with one redirect status.
 *
 * @param status - Redirect status.
 * @param location - Redirect target.
 * @returns The fixture.
 */
async function bounce(status: number, location: string): Promise<Fixture> {
  return serve((_request: IncomingMessage, response: ServerResponse) : void => {
    response.writeHead(status, { location });
    response.end();
  });
}

/**
 * Starts a target plus a source that redirects into it.
 *
 * @param status - Redirect status.
 * @param options - Target body and optional probe.
 * @returns The sandbox and both fixtures.
 */
async function crossLab(status: number, options: { readonly body?: string; readonly probe?: Probe } = {}): Promise<CrossLab> {
  const target: Fixture = await textServer(options.body ?? "should not run", options.probe);
  const source: Fixture = await bounce(status, `${target.url}/capture`);
  return { sb: await sandbox(), source, target };
}

/**
 * Starts one server whose `/start` path redirects to `location`.
 *
 * @param status - Redirect status.
 * @param probe - Optional request record.
 * @param location - Redirect target path.
 * @returns The fixture.
 */
async function sameFixture(status: number, probe?: Probe, location: string = "/capture"): Promise<Fixture> {
  const collect: (request: IncomingMessage, response: ServerResponse) => void = bodyHandler("ok", probe);
  return serve((request: IncomingMessage, response: ServerResponse) : void => {
    if (request.url === "/start") {
      response.writeHead(status, { location });
      response.end();
      return;
    }
    collect(request, response);
  });
}

/**
 * Builds a same-origin redirect lab.
 *
 * @param status - Redirect status.
 * @param probe - Optional request record.
 * @returns The sandbox and fixture.
 */
async function sameLab(status: number, probe?: Probe): Promise<SameLab> {
  return { sb: await sandbox(), fixture: await sameFixture(status, probe) };
}

/**
 * Creates a job manager that is disposed with the test.
 *
 * @param dir - Job status directory.
 * @param extra - Optional cap overrides.
 * @returns The manager.
 */
function jobManager(dir: string, extra: { limit?: number; retainedLimit?: number; maxResultBytes?: number } = {}): JobManager {
  const manager: JobManager = new JobManager({
    dir,
    ttlMs: 60_000,
    ...extra,
  });
  runtimeCleanups().push(() : void => manager.dispose());
  return manager;
}

/**
 * Completes one job and returns its id.
 *
 * @param manager - Job manager.
 * @returns The completed job id.
 */
async function finished(manager: JobManager): Promise<string> {
  const job: JobStatus = await manager.start("stat", async () : Promise<RenderedResult> => ({ content: "ok", metadata: { ok: true } }));
  await manager.wait(job.id, 1000);
  return job.id;
}

/**
 * Returns a run function whose result the caller releases later.
 *
 * @param sink - Collects the pending resolver.
 * @returns The pending run function.
 */
function deferredRun(sink: ((value: RenderedResult) => void)[]): () => Promise<RenderedResult> {
  return (): Promise<RenderedResult> => new Promise<RenderedResult>((resolve : (value: RenderedResult | PromiseLike<RenderedResult>) => void) : void => {
    sink.push(resolve);
  });
}

/**
 * Starts a job that stays running until the test releases it.
 *
 * @param manager - Job manager.
 * @returns The running job and its release function.
 */
async function paused(manager: JobManager): Promise<{ job: JobStatus; release: (value: RenderedResult) => void }> {
  const sink: ((value: RenderedResult) => void)[] = [];
  const job: JobStatus = await manager.start("cp", deferredRun(sink));
  return { job, release: sink[0] as (value: RenderedResult) => void };
}

/**
 * Splits settled results into values and reasons.
 *
 * @param results - Settled results.
 * @returns Fulfilled values and rejection reasons.
 */
function splitSettled<T>(results: readonly PromiseSettledResult<T>[]): { fulfilled: T[]; rejected: unknown[] } {
  const fulfilled: T[] = [];
  const rejected: unknown[] = [];
  for (const result of results) {
    if (result.status === "fulfilled") fulfilled.push(result.value);
    else rejected.push(result.reason);
  }
  return { fulfilled, rejected };
}

/**
 * Runs a plugin tool and returns its result envelope.
 *
 * @param tool - Tool to run.
 * @param input - Raw tool input.
 * @param context - Tool context.
 * @returns The result envelope.
 */
async function execTool<T>(tool: EditorTool, input: unknown, context: FakeToolContext): Promise<T> {
  return (await tool.execute(input, context)) as T;
}

/**
 * Runs a plugin tool and parses its JSON content.
 *
 * @param tool - Tool to run.
 * @param input - Raw tool input.
 * @param context - Tool context.
 * @returns The parsed content.
 */
async function execContent<T>(tool: EditorTool, input: unknown, context: FakeToolContext): Promise<T> {
  const envelope: { content: string } = await execTool<{ content: string }>(tool, input, context);
  return JSON.parse(envelope.content) as T;
}

/**
 * Asserts that a job start is refused with a matching message.
 *
 * @param manager - Job manager.
 * @param pattern - Expected refusal message.
 */
async function expectRefused(manager: JobManager, pattern: RegExp): Promise<void> {
  await expect(manager.start("stat", async () : Promise<RenderedResult> => ({ content: "ok", metadata: {} })))
    .rejects.toThrow(pattern);
}

describe("command cwd symlink boundary", () : void => {
  /** Runs the `asserts the canonical external directory and runs there` test. */
  const run0 = async () : Promise<void> => {
    const sb: Sandbox = await sandbox();
    const realOutside: string = await outsideLink(sb.root);

    const run = await runSpec(
      commandTool,
      {
        command: "node",
        args: ["-e", "process.stdout.write(process.cwd())"],
        cwd: "outside-link",
      },
      sb,
      { allowCommands: ["node"] },
    );
    const body: { stdout: string } = JSON.parse(run.result.stdout.toString()) as { stdout: string };
    expect(body.stdout).toBe(realOutside);
    expect(run.requests).toContainEqual(
      expect.objectContaining({
        action: "external_directory",
        resources: [`${realOutside}/*`],
      }),
    );
  };

  /** Runs the `denies the external boundary before spawning` test. */
  const run1 = async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox } = await setup();
    const realOutside: string = await outsideLink(root);
    const marker: string = path.join(realOutside, "spawned.txt");
    const requests: PermissionAssertInput[] = [];
    const context: FakeToolContext = makeToolContext();
    /**
     * Records requests and rejects external directory access.
     *
     * @param request - Permission request.
     */
    const assert: (request: PermissionAssertInput) => Promise<void> = async (request: PermissionAssertInput): Promise<void> => {
      requests.push(request);
      if (request.action === "external_directory") throw new Error("external denied by test");
    };
    const gate: PermissionGate = new PermissionGate(
      context,
      "fs_command",
      (full: string) : string => sb.resource(full),
      assert,
    );
    const parsed: Parameters<typeof commandTool.run>[1] = parseSchema<Parameters<typeof commandTool.run>[1]>(
      commandTool.schema,
      {
        command: "node",
        args: ["-e", `require("fs").writeFileSync(${JSON.stringify(marker)}, "x")`],
        cwd: "outside-link",
      },
      "command input",
    );

    await expect(
      commandTool.run(
        {
          sandbox: sb,
          permission: gate,
          permissionFor: (action: string) : PermissionGate =>
            new PermissionGate(
              context,
              action,
              (full: string) : string => sb.resource(full),
              assert,
            ),
          concurrency: 4,
          signal: new AbortController().signal,
          tmpdir: os.tmpdir(),
        },
        parsed,
        {},
      ),
    ).rejects.toThrow("external denied by test");

    expect(requests.map((request: PermissionAssertInput) : string => request.action)).toEqual(["fs_command", "external_directory"]);
    expect(requests[1]?.resources).toEqual([`${realOutside}/*`]);
    expect(await pathExists(marker)).toBe(false);
  };

  it("asserts the canonical external directory and runs there", run0);
  it("denies the external boundary before spawning", (): Promise<void> => run1());
});

describe("curl redirect security", () : void => {
  const source: URL = new URL("https://a.test/one");
  const refusals: readonly { readonly name: string; readonly status: number; readonly input: Record<string, unknown> }[] = [
    { name: "rejects a cross-origin redirect carrying custom credentials", status: 302, input: { headers: { Authorization: "Bearer secret", "X-Api-Key": "secret" } } },
    { name: "rejects a cross-origin 307 redirect that would resend the body", status: 307, input: { method: "POST", body: "payload" } },
    { name: "still refuses a 303 that would carry custom auth", status: 303, input: { method: "POST", body: "payload", headers: { "X-Api-Key": "secret" } } },
    { name: "still refuses a cross-origin 302 POST body", status: 302, input: { method: "POST", body: "payload" } },
  ];

  for (const item of refusals) {
    it(item.name, async () : Promise<void> => {
      const lab: CrossLab = await crossLab(item.status);
      await expect(runSpec(curlTool, { url: `${lab.source.url}/start`, ...item.input }, lab.sb)).rejects.toMatchObject({ code: "unsupported" });
      expect(lab.target.hits).toBe(0);
    });
  }

  it("keeps caller headers on same-origin redirects", () : void => {
    const headers: Record<string, string> = {
      Authorization: "Bearer secret",
      Cookie: "a=1",
      "Proxy-Authorization": "Basic x",
      "X-Test": "keep",
    };
    const same: Record<string, string> = headersForRedirect(headers, source, new URL("https://a.test/two"), "GET", false);
    expect(same).toBe(headers);
  });

  it("rejects cross-origin redirects with credentials, unsafe methods or a body", () : void => {
    const refused: readonly { readonly headers?: Record<string, string>; readonly to?: string; readonly method?: string; readonly body?: boolean; readonly error: RegExp }[] = [
      { headers: { Authorization: "Bearer secret" }, error: /cross-origin/ },
      { headers: { "X-Api-Key": "secret" }, error: /cross-origin/ },
      { method: "POST", error: /cross-origin/ },
      { body: true, error: /cross-origin/ },
      { to: "https://user@b.test/two", error: /embedded credentials/ },
      { to: "https://:pass@b.test/two", error: /embedded credentials/ },
    ];
    for (const row of refused) {
      expect(() : Record<string, string> =>
        headersForRedirect(
          row.headers ?? {},
          source,
          new URL(row.to ?? "https://b.test/two"),
          row.method ?? "GET",
          row.body ?? false,
        ),
      ).toThrow(row.error);
    }
    expect(headersForRedirect(
      { Accept: "text/plain" },
      source,
      new URL("https://b.test/two"),
      "GET",
      false,
    )).toEqual({ Accept: "text/plain" });
  });

  it("rejects an HTTPS to HTTP downgrade", () : void => {
    expect(() : Record<string, string> => headersForRedirect({}, new URL("https://a.test/"), new URL("http://a.test/"), "GET", false))
      .toThrow(/HTTPS to HTTP/);
  });

  /** Runs the `writes partial chunks fully and rejects zero progress` test. */
  const run2 = async () : Promise<void> => {
    const written: Buffer[] = [];
    const partial: { write(buffer: Buffer, offset: number, length: number): Promise<{ bytesWritten: number }> } = {
      async write(buffer: Buffer, offset: number, length: number) : Promise<{ bytesWritten: number }> {
        const bytesWritten: number = Math.min(2, length);
        written.push(buffer.subarray(offset, offset + bytesWritten));
        return { bytesWritten };
      },
    };
    await writeChunkFully(partial, Buffer.from("abcdef"));
    expect(Buffer.concat(written).toString("utf8")).toBe("abcdef");

    const zero: { write(): Promise<{ bytesWritten: number }> } = {
      async write() : Promise<{ bytesWritten: number }> {
        return { bytesWritten: 0 };
      },
    };
    await expect(writeChunkFully(zero, Buffer.from("x"))).rejects.toMatchObject({ code: "io" });
  };

  /** Runs the `follows a bodyless cross-origin GET with safe headers` test. */
  const run3 = async () : Promise<void> => {
    const probe: Probe = {};
    const lab: CrossLab = await crossLab(302, { body: "ok", probe });
    const { result } = await runSpec(curlTool, { url: `${lab.source.url}/start`, headers: { Accept: "text/plain" } }, lab.sb);
    expect(result.stdout.toString()).toBe("ok");
    expect(probe.headers?.accept).toBe("text/plain");
  };

  /** Runs the `rewrites a 303 POST to a safe bodyless GET across origins` test. */
  const run4 = async () : Promise<void> => {
    const seen: Probe = probeRecord();
    const lab: CrossLab = await crossLab(303, { body: "ok", probe: seen });
    const run = await runSpec(curlTool, { url: `${lab.source.url}/start`, method: "POST", body: "payload" }, lab.sb);
    expect(run.result.stdout.toString()).toBe("ok");
    expect(seen.method).toBe("GET");
    expect(seen.body).toBe("");
  };

  /** Runs the `rewrites a same-origin 302 POST after the policy` test. */
  const run5 = async () : Promise<void> => {
    const probe: Probe = {};
    const lab: SameLab = await sameLab(302, probe);
    const { result } = await runSpec(curlTool, { url: `${lab.fixture.url}/start`, method: "POST", body: "payload" }, lab.sb);
    expect(result.stdout.toString()).toBe("ok");
    expect(probe.method).toBe("GET");
    expect(probe.body).toBe("");
  };

  /** Runs the `keeps credentials on a same-origin redirect` test. */
  const run6 = async () : Promise<void> => {
    const probe = {};
    const lab: SameLab = await sameLab(302, probe);
    const result = (await runSpec(curlTool, { url: `${lab.fixture.url}/start`, headers: { Authorization: "Bearer secret" } }, lab.sb)).result;
    expect(result.stdout.toString()).toBe("ok");
    expect(probe.headers?.authorization).toBe("Bearer secret");
  };

  /** Runs the `rejects an HTTPS to HTTP redirect before the second request` test. */
  const run7 = async () : Promise<void> => {
    const fetchMock = vi.fn(async () : Promise<Response> => new Response(null, {
      status: 302,
      headers: { location: "http://example.com/next" },
    }));
    const sb: Sandbox = await sandbox();
    await expect(
      withRuntime(
        { ...getRuntime(), fetch: fetchMock as unknown as typeof globalThis.fetch },
        async () : Promise<unknown> => runSpec(
          curlTool,
          { url: "https://example.com/start" },
          sb,
        ),
      ),
    ).rejects.toMatchObject({ code: "unsupported" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  };

  /** Runs the `propagates a denied permission on a redirect hop` test. */
  const run8 = async () : Promise<void> => {
    const loaded: Loaded = await loadPlugin("fs-curl-hop-");
    const fixture: Fixture = await sameFixture(302, undefined, "/blocked");
    loaded.harness.context.permission.assert = async (request: PermissionAssertInput): Promise<void> => {
      if (request.resources.includes(`${fixture.url}/blocked`)) throw new Error("redirect hop denied");
    };

    await expect(
      toolNamed(loaded.tools, "curl").execute({ url: `${fixture.url}/start` }, makeToolContext()),
    ).rejects.toThrow("redirect hop denied");
  };

  it("writes partial chunks fully and rejects zero progress", run2);
  it("follows a bodyless cross-origin GET with safe headers", (): Promise<void> => run3());
  it("rewrites a 303 POST to a safe bodyless GET across origins", async () => run4());
  it("rewrites a same-origin 302 POST after the policy", run5);
  it("keeps credentials on a same-origin redirect", (): Promise<void> => run6());
  it("rejects an HTTPS to HTTP redirect before the second request", async () => run7());
  it("propagates a denied permission on a redirect hop", run8);
});

describe("curl permission propagation", () : void => {
  /** Runs the `propagates a webfetch denial through plugin execute` test. */
  const run9 = async () : Promise<void> => {
    const loaded: Loaded = await loadPlugin("fs-curl-deny-");
    loaded.harness.context.permission.assert = async (): Promise<never> => {
      throw new Error("permission denied by test");
    };
    await expect(
      toolNamed(loaded.tools, "curl").execute({ url: "https://example.com/" }, makeToolContext()),
    ).rejects.toThrow("permission denied by test");
  };

  /** Runs the `gates external curl output on the containing directory` test. */
  const run10 = async () : Promise<void> => {
    const loaded: Loaded = await loadPlugin("fs-curl-out-boundary-");
    const realOutside: string = await fs.realpath((await outside()).dir);
    const fixture: Fixture = await textServer("body");
    const requests: PermissionAssertInput[] = [];
    loaded.harness.context.permission.assert = async (request: PermissionAssertInput): Promise<void> => {
      requests.push(request);
    };

    await toolNamed(loaded.tools, "curl").execute(
      {
        url: `${fixture.url}/body`,
        output: path.join(realOutside, "out.txt"),
      },
      makeToolContext(),
    );

    const external: PermissionAssertInput | undefined = requests.find((request: PermissionAssertInput) : boolean => request.action === "external_directory");
    expect(external?.resources).toEqual([`${realOutside}/*`]);
    expect(await fs.readFile(path.join(realOutside, "out.txt"), "utf8")).toBe("body");
  };

  /** Runs the `propagates an external output denial through plugin execute` test. */
  const run11 = async () : Promise<void> => {
    const loaded: Loaded = await loadPlugin("fs-curl-out-deny-");
    const outsideValue: { dir: string; file: string } = await outside();
    const fixture: Fixture = await textServer("body");
    loaded.harness.context.permission.assert = async (request: PermissionAssertInput): Promise<void> => {
      if (request.action === "external_directory") throw new Error("external denied by test");
    };
    await expect(
      toolNamed(loaded.tools, "curl").execute(
        {
          url: `${fixture.url}/body`,
          output: path.join(outsideValue.dir, "out.txt"),
        },
        makeToolContext(),
      ),
    ).rejects.toThrow("external denied by test");
  };

  it("propagates a webfetch denial through plugin execute", run9);
  it("gates external curl output on the containing directory", (): Promise<void> => run10());
  it("propagates an external output denial through plugin execute", async () => run11());
});

describe("relay resource validation", () : void => {
  /**
   * Round-trips a resource through the decision request codec.
   *
   * @param resource - Resource to round-trip.
   * @returns The decoded resource.
   */
  function decoded(resource: string): string {
    const frame: Buffer = encodeDecisionRequest({
      id: 1n,
      resource,
      port: 443,
      proto: 1,
    });
    return decodeDecisionRequest(frame.subarray(4)).resource;
  }

  it("accepts DNS, host:port, IPv4, bare IPv6 and bracketed IPv6 Host forms", () : void => {
    const accepted: readonly string[] = [...String.raw`example.com
example.com.
example.com:443
example.com:65535
localhost
localhost:8080
127.0.0.1
127.0.0.1:80
2001:db8::1
::1
[::1]
[::1]:443
[2001:db8::1]:8443
[::ffff:192.0.2.1]
_service._tcp.example.com
xn--bcher-kva.example
EXAMPLE.COM`.split("\n"), "a".repeat(255)];
    for (const resource of accepted) expect(decoded(resource)).toBe(resource);
  });

  it("rejects glob and malformed resource syntax", () : void => {
    const rejected: readonly string[] = String.raw`*
*.example.com
a?b
a{b}
a[b]
foo[bar]
foo]
[::1
[]
[127.0.0.1]
[::1]x
[::1]:
[::1]:0
[::1]:65536
[::1]:abc
[::1]:123456
.
.example
example..com
example.com..
example.com:
example.com:abc
example.com:0
:443
a:
1:2:3
-foo
foo-
a/b
a\b
a,b
a@b
a#b`.split("\n");
    for (const resource of rejected) {
      expect(() : string => decoded(resource)).toThrow(RelayProtocolError);
    }
  });

  /** Runs the `closes the control link without asking for a wildcard grant` test. */
  const run12 = async () : Promise<void> => {
    const globs: readonly string[] = ["*", "*.example.com"];
    for (const resource of globs) {
      const baseDir: string = await temp("fs-relay-glob-");
      const seen: string[] = [];
      const server: RelayControlServer = new RelayControlServer({
        runId: 7n,
        assertNetwork: async (value: string) : Promise<void> => {
          seen.push(value);
        },
        baseDir,
      });
      await server.start();
      try {
        const socket: net.Socket = net.createConnection(server.socketPath);
        socket.on("error", () : void => {
          return;
        });
        await once(socket, "connect");
        const hello: Buffer = Buffer.alloc(14);
        hello.set([RELAY_HELLO, 1], 0);
        hello.writeBigUInt64BE(7n, 2);
        hello.writeUInt32BE(4242, 10);
        socket.write(encodeFrame(hello));
        await once(socket, "data");
        socket.write(encodeDecisionRequest({
          id: 1n,
          resource,
          port: 443,
          proto: 1,
        }));
        const closed: Promise<never> = new Promise<never>((_resolve: (value: never) => void, reject: (reason?: unknown) => void) : void => {
          setTimeout(() : void => reject(new Error("relay did not close")), 3000).unref();
        });
        await Promise.race([once(socket, "close"), closed]);
        expect(seen).toEqual([]);
      } finally {
        await server.close();
      }
    }
  };

  it("closes the control link without asking for a wildcard grant", run12);
});

describe("job retention cap", () : void => {
  /** Runs the `evicts the oldest finished job and removes its status file` test. */
  const run13 = async () : Promise<void> => {
    const dir: string = await temp("fs-jobs-retained-");
    const manager = jobManager(dir, { retainedLimit: 3 });
    const ids: string[] = [];
    for (let index: number = 0; index < 4; index++) ids.push(await finished(manager));

    const first: string = ids[0] as string;
    expect(manager.list()).toHaveLength(3);
    expect(() : JobStatus => manager.status(first)).toThrow(/job not found/);
    expect(await pathExists(path.join(dir, `${first}.json`))).toBe(false);
    for (const id of ids.slice(1)) {
      expect(await pathExists(path.join(dir, `${id}.json`))).toBe(true);
    }
    expect(manager.status(ids[3] as string).state).toBe("completed");
  };

  /** Runs the `keeps a running job while evicting finished ones` test. */
  const run14 = async () : Promise<void> => {
    const manager: JobManager = jobManager(await temp("fs-jobs-running-"), { retainedLimit: 3 });
    const running: { job: JobStatus; release: (value: RenderedResult) => void } = await paused(manager);
    await finished(manager);
    await finished(manager);
    await finished(manager);

    expect(manager.list().map((job: JobStatus) : string => job.id)).toContain(running.job.id);
    expect(manager.status(running.job.id).state).toBe("running");
    running.release({ content: "ok", metadata: { ok: true } });
    await manager.wait(running.job.id, 1000);
  };

  /** Runs the `rejects a new job when only running jobs fill the retained window` test. */
  const run15 = async () : Promise<void> => {
    const manager: JobManager = jobManager(await temp("fs-jobs-full-"), { limit: 4, retainedLimit: 1 });
    const running: { job: JobStatus; release: (value: RenderedResult) => void } = await paused(manager);

    await expect(manager.start("stat", async () : Promise<RenderedResult> => ({ content: "ok", metadata: { ok: true } }))).rejects.toMatchObject({ code: "busy" });
    running.release({ content: "ok", metadata: { ok: true } });
    await manager.wait(running.job.id, 1000);
  };

  /** Runs the `holds both caps under simultaneous starts` test. */
  const run16 = async () : Promise<void> => {
    const dir: string = await temp("fs-jobs-concurrent-");
    const manager: JobManager = jobManager(dir, { limit: 4, retainedLimit: 4 });
    const pre: string[] = [];
    for (let index: number = 0; index < 3; index++) pre.push(await finished(manager));

    let maxRetained: number = 0;
    let maxRunning: number = 0;
    /**
     * Records the current retained and running counts.
     *
     * @returns
     */
    const snapshot: () => void = (): void => {
      const rows: JobStatus[] = manager.list();
      maxRetained = Math.max(maxRetained, rows.length);
      maxRunning = Math.max(maxRunning, rows.filter((row: JobStatus) : boolean => row.state === "running").length);
    };
    /**
     * Snapshots and returns an immediate result.
     *
     * @returns
     */
    const run: () => Promise<RenderedResult> = async (): Promise<RenderedResult> => {
      snapshot();
      return { content: "ok", metadata: { ok: true } };
    };

    const results: PromiseSettledResult<JobStatus>[] = await Promise.allSettled(
      Array.from({ length: 12 }, () : Promise<JobStatus> => manager.start("stat", run)),
    );
    snapshot();

    const { fulfilled, rejected }: { fulfilled: JobStatus[]; rejected: unknown[] } = splitSettled(results);
    expect(fulfilled.length).toBeGreaterThanOrEqual(4);
    for (const reason of rejected) expect(reason).toMatchObject({ code: "busy" });
    expect(maxRetained).toBeLessThanOrEqual(4);
    expect(maxRunning).toBeLessThanOrEqual(4);
    expect(manager.list().length).toBeLessThanOrEqual(4);
    for (const id of pre) expect(() : JobStatus => manager.status(id)).toThrow(/job not found/);
    // Let every retained job write its final status before afterEach removes the
    // directory; otherwise an in-flight write can recreate a file mid-rm. Wait on
    // every retained row, not only the running ones: a job can flip to finished
    // while its final status write is still pending. No admission happens after
    // the starts settle, so this list cannot shrink underneath the waits.
    for (const row of manager.list()) {
      await manager.wait(row.id, 1000);
    }
  };

  /** Runs the `holds the running cap under simultaneous starts` test. */
  const run17 = async () : Promise<void> => {
    const manager = jobManager(await temp("fs-jobs-concurrent-running-"), { limit: 2, retainedLimit: 20 });
    const releases: ((value: RenderedResult) => void)[] = [];

    const results: PromiseSettledResult<JobStatus>[] = await Promise.allSettled(
      Array.from({ length: 8 }, () : Promise<JobStatus> => manager.start("cp", deferredRun(releases))),
    );
    const { fulfilled, rejected }: { fulfilled: JobStatus[]; rejected: unknown[] } = splitSettled(results);

    expect(fulfilled).toHaveLength(2);
    expect(manager.list()).toHaveLength(2);
    for (const reason of rejected) expect(reason).toMatchObject({ code: "busy" });

    for (const release of releases) release({ content: "ok", metadata: { ok: true } });
    for (const result of fulfilled) await manager.wait(result.id, 1000);
  };

  it("evicts the oldest finished job and removes its status file", run13);
  it("keeps a running job while evicting finished ones", (): Promise<void> => run14());
  it("rejects a new job when only running jobs fill the retained window", async () => run15());
  it("holds both caps under simultaneous starts", run16);
  it("holds the running cap under simultaneous starts", (): Promise<void> => run17());
});

describe("job ownership", () : void => {
  /**
   * Loads the plugin and returns its mkdir and job tools.
   *
   * @returns The registered tools.
   */
  async function loadJobTools(): Promise<readonly EditorTool[]> {
    const root: string = await temp("fs-jobs-owner-");
    return activate(makePluginHarness(root, { jobDir: path.join(root, "jobs") }));
  }

  /**
   * Builds a tool context for another session.
   *
   * @param sessionID - Session id for the context.
   * @returns The tool context.
   */
  function session(sessionID: string): FakeToolContext {
    return { ...makeToolContext(), sessionID };
  }

  /** Runs the `scopes list, status, wait and cancel to the originating session` test. */
  const run18 = async () : Promise<void> => {
    const tools: readonly EditorTool[] = await loadJobTools();
    const mkdir: EditorTool = toolNamed(tools, "mkdir");
    const job: EditorTool = toolNamed(tools, "job");
    const a: FakeToolContext = session("ses_a");
    const b: FakeToolContext = session("ses_b");

    const started: { content: string } = await execTool(mkdir, { path: "owned", verbose: true, background: true }, a);
    const payload: { jobId: string } = JSON.parse(started.content) as { jobId: string };

    const aWait = await execTool<{ content: string; metadata: Record<string, unknown> }>(job, { id: payload.jobId, wait: true, timeoutMs: 1000 }, a);
    expect(aWait.content).toContain("Directory created");
    expect(aWait.metadata).toMatchObject({ state: "completed", timedOut: false });

    const bList = await execContent<{ jobs: { id: string }[] }>(job, { list: true }, b);
    expect(bList.jobs).toEqual([]);

    const bStatus = await execTool<{ content: string; metadata: Record<string, unknown> }>(job, { id: payload.jobId }, b);
    expect(bStatus.content).toMatch(/^ERROR: job not found/);
    expect(bStatus.metadata).toMatchObject({ code: "not-found", ok: false });

    const bCancel: { content: string } = await execTool(job, { id: payload.jobId, cancel: true }, b);
    expect(bCancel.content).toMatch(/^ERROR: job not found/);

    const bWait: { content: string } = await execTool(job, { id: payload.jobId, wait: true, timeoutMs: 100 }, b);
    expect(bWait.content).toMatch(/^ERROR: job not found/);
    expect(bWait.content).not.toContain("Directory created");

    const aList = await execContent<{ jobs: { id: string }[] }>(job, { list: true }, a);
    expect(aList.jobs.map((entry: { id: string }) : string => entry.id)).toContain(payload.jobId);

    const aStatus = await execContent<{ state: string }>(job, { id: payload.jobId }, a);
    expect(aStatus.state).toBe("completed");

    const aCancel = await execContent<{ state: string }>(job, { id: payload.jobId, cancel: true }, a);
    expect(aCancel.state).toBe("completed");
  };

  /** Runs the `rejects empty or missing session ids without creating a shared job` test. */
  const run19 = async () : Promise<void> => {
    const tools: readonly EditorTool[] = await loadJobTools();
    const mkdir: EditorTool = toolNamed(tools, "mkdir");
    const job: EditorTool = toolNamed(tools, "job");
    const sourceSessionID: (string | undefined)[] = ["", undefined];
    for (const sessionID of sourceSessionID) {
      const context: FakeToolContext = {
        ...makeToolContext(),
        sessionID: sessionID as string,
      };
      const started = await execTool<{ content: string; metadata: Record<string, unknown> }>(mkdir, { path: "no-session", background: true }, context);
      expect(started.content).toMatch(/^ERROR: .*session/);
      expect(started.metadata).toMatchObject({ ok: false, code: "invalid" });

      const listed = await execTool<{ content: string; metadata: Record<string, unknown> }>(job, { list: true }, context);
      expect(listed.content).toMatch(/^ERROR: .*session/);
      expect(listed.metadata).toMatchObject({ ok: false, code: "invalid" });
    }
  };

  /** Runs the `rejects an explicitly empty owner at the manager boundary` test. */
  const run20 = async () : Promise<void> => {
    const dir: string = await temp("fs-jobs-owner-empty-");
    const manager: JobManager = jobManager(dir);
    await expect(manager.start(
      "stat",
      async () : Promise<RenderedResult> => ({ content: "ok", metadata: {} }),
      "",
    ),
    )
      .rejects.toMatchObject({ code: "invalid" });
    expect(manager.list("")).toEqual([]);
  };

  it("scopes list, status, wait and cancel to the originating session", run18);
  it("rejects empty or missing session ids without creating a shared job", (): Promise<void> => run19());
  it("rejects an explicitly empty owner at the manager boundary", async () => run20());
});

describe("job status privacy", () : void => {
  /** Runs the `uses private modes and never writes result content` test. */
  const run21 = async () : Promise<void> => {
    const dir: string = await temp("fs-jobs-mode-");
    await fs.chmod(dir, 0o755);
    const manager: JobManager = jobManager(dir);

    const secret: RenderedResult = { content: "SECRET-RESULT-CONTENT", metadata: { ok: true } };
    const job: JobStatus = await manager.start("cat", async () : Promise<RenderedResult> => secret);
    await manager.wait(job.id, 1000);

    expect((await fs.stat(dir)).mode & 0o777).toBe(0o700);
    const file: string = path.join(dir, `${job.id}.json`);
    expect((await fs.stat(file)).mode & 0o777).toBe(0o600);
    const raw: string = await fs.readFile(file, "utf8");
    expect(raw).not.toContain("SECRET-RESULT-CONTENT");
    const parsed: unknown = JSON.parse(raw);
    expect(parsed).toMatchObject({
      id: job.id,
      tool: "cat",
      state: "completed",
      hasResult: true,
    });
    expect(parsed).not.toHaveProperty("statusPath");
    expect(await fs.readdir(dir)).toEqual([`${job.id}.json`]);
  };

  /** Runs the `refuses a symlinked job directory and leaves the outside target unchanged` test. */
  const run22 = async () : Promise<void> => {
    const root: string = await temp("fs-jobs-symlink-");
    const target: string = await outsideTarget();
    const link: string = path.join(root, "jobs-link");
    await fs.symlink(target, link, "dir");

    const manager = jobManager(link);
    await expectRefused(manager, /symbolic link/);

    expect((await fs.stat(target)).mode & 0o777).toBe(0o755);
    expect(await fs.readdir(target)).toEqual([]);
    expect(manager.list()).toEqual([]);
  };

  /** Runs the `refuses a symlinked intermediate parent and leaves the outside target unchanged` test. */
  const run23 = async () : Promise<void> => {
    const outsideValue = await outside();
    await fs.chmod(outsideValue.dir, 0o755);
    const parent: string = path.join(await temp("fs-jobs-parent-symlink-"), "parent");
    await fs.symlink(outsideValue.dir, parent, "dir");

    const manager: JobManager = jobManager(path.join(parent, "jobs"));
    await expectRefused(manager, /symbolic link/);

    expect((await fs.stat(outsideValue.dir)).mode & 0o777).toBe(0o755);
    expect(await fs.readdir(outsideValue.dir)).toEqual(["secret.txt"]);
    expect(await pathExists(path.join(outsideValue.dir, "jobs"))).toBe(false);
    expect(manager.list()).toEqual([]);
  };

  /** Runs the `supports an ordinary nested job directory` test. */
  const run24 = async () : Promise<void> => {
    const dir: string = path.join(await temp("fs-jobs-nested-"), "a", "b");
    const manager = jobManager(dir);
    const id: string = await finished(manager);

    expect((await fs.stat(dir)).mode & 0o777).toBe(0o700);
    expect(await pathExists(path.join(dir, `${id}.json`))).toBe(true);
  };

  /** Runs the `refuses the filesystem root as a job directory` test. */
  const run25 = async () : Promise<void> => {
    const manager = jobManager("/");
    await expectRefused(manager, /filesystem root/);
    expect(manager.list()).toEqual([]);
  };

  /** Runs the `keeps error detail in memory but not in the status file` test. */
  const run26 = async () : Promise<void> => {
    const dir: string = await temp("fs-jobs-error-");
    const manager: JobManager = jobManager(dir);
    const sensitive: string = "https://secret.example/token?value=1";

    const job: JobStatus = await manager.start("curl", async () : Promise<never> => {
      throw new Error(sensitive);
    });
    const waited: JobWait = await manager.wait(job.id, 1000);
    expect(waited.status).toMatchObject({ state: "failed", error: sensitive });

    const raw: string = await fs.readFile(path.join(dir, `${job.id}.json`), "utf8");
    const parsed: unknown = JSON.parse(raw);
    expect(raw).not.toContain(sensitive);
    expect(parsed).not.toHaveProperty("error");
    expect(parsed).not.toHaveProperty("statusPath");
  };

  /** Runs the `bounds one rendered result and records truncation metadata` test. */
  const run27 = async () : Promise<void> => {
    const dir: string = await temp("fs-jobs-cap-");
    const manager: JobManager = jobManager(dir, { maxResultBytes: 64 });

    const ascii: JobStatus = await manager.start("cat", async () : Promise<{ content: string; metadata: { ok: boolean } }> => ({
      content: "x".repeat(200),
      metadata: { ok: true },
    }));
    const asciiWait: JobWait = await manager.wait(ascii.id, 1000);
    expect(asciiWait.result?.metadata).toMatchObject({ truncated: true, originalBytes: 200 });
    expect(asciiWait.result?.content.length).toBeLessThan(200);
    expect(asciiWait.result?.content.endsWith("[truncated]")).toBe(true);

    const multibyte: JobStatus = await manager.start("cat", async () : Promise<{ content: string; metadata: { ok: boolean } }> => ({
      content: `a${"é".repeat(100)}`,
      metadata: { ok: true },
    }));
    const multibyteWait: JobWait = await manager.wait(multibyte.id, 1000);
    expect(multibyteWait.result?.metadata).toMatchObject({ truncated: true, originalBytes: 201 });
    expect(multibyteWait.result?.content.endsWith("[truncated]")).toBe(true);

    const binary: JobStatus = await manager.start("cat", async () : Promise<{ content: string; metadata: { encoding: string } }> => ({
      content: "A".repeat(200),
      metadata: { encoding: "base64" },
    }));
    const binaryWait: JobWait = await manager.wait(binary.id, 1000);
    expect(binaryWait.result).toMatchObject({
      content: "",
      metadata: {
        encoding: "base64",
        truncated: true,
        originalBytes: 200,
      },
    });

    const tinyDir: string = await temp("fs-jobs-cap-tiny-");
    const tiny: JobManager = jobManager(tinyDir, { maxResultBytes: 12 });
    const tinyJob: JobStatus = await tiny.start("cat", async () : Promise<RenderedResult> => ({
      content: "x".repeat(20),
      metadata: {},
    }));
    const tinyWait: JobWait = await tiny.wait(tinyJob.id, 1000);
    expect(tinyWait.result?.content).toBe("\n[truncated]");
  };

  it("uses private modes and never writes result content", run21);
  it("refuses a symlinked job directory and leaves the outside target unchanged", (): Promise<void> => run22());
  it("refuses a symlinked intermediate parent and leaves the outside target unchanged", async () => run23());
  it("supports an ordinary nested job directory", run24);
  it("refuses the filesystem root as a job directory", (): Promise<void> => run25());
  it("keeps error detail in memory but not in the status file", async () => run26());
  it("bounds one rendered result and records truncation metadata", run27);
});
