import * as fs from "node:fs/promises";
import * as os from "node:os";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createServer as createHttpsServer } from "node:https";
// eslint-disable-next-line n/no-unsupported-features/node-builtins -- stable since Node 22.19; engines require >=22.22.2
import { rootCertificates, setDefaultCACertificates } from "node:tls";
import type { AddressInfo } from "node:net";
import { getRuntime, withRuntime } from "../../src/core/runtime.js";
import * as path from "node:path";
import plugin from "../../src/index.js";
import type { FakeEditor, FakeToolContext } from "../helpers.js";
import { makePluginHarness, makeRoot, makeToolContext } from "../helpers.js";
import { runtimeRoots } from "../setup-runtime.js";

// The HTTPS fixture uses a committed self-signed certificate; trust it only here.
import type { ConformanceCase, ConformanceManifest, ConformanceResult, FixtureOp } from "./types.js";

/** Exact numeric runtime tokens. */
const NUMERIC_TOKENS: Readonly<Record<string, number>> = { "{{uid}}": process.getuid?.() ?? 0, "{{gid}}": process.getgid?.() ?? 0, "{{pid}}": process.pid };

/** Runtime token values shared by one session. */
interface RuntimeTokens { job: string; base: string; tlsBase: string }

/** The rendered shape every registered tool returns. */
interface RenderedToolResult {
  readonly content: string;
  readonly metadata: Readonly<Record<string, unknown>>;
}

/** Structural view of one registered tool. */
type SessionTool = Readonly<{ name: string; execute: (input: unknown, context: FakeToolContext) => Promise<unknown> }>;

/** One started plugin instance used by conformance cases. */
export type ConformanceSession = Readonly<{
  root: string;
  editor: FakeEditor;
  run: (item: ConformanceCase) => Promise<ConformanceResult>;
  cleanup: () => Promise<void>;
}>;

/**
 * Writes one file fixture from text or base64 data.
 *
 * @param fixture - Write or base64 write operation.
 * @param full - Absolute destination path.
 * @returns Resolves once written.
 */
async function writeFixture({ fixture, full }: Readonly<{ fixture: Extract<FixtureOp, { op: "write" | "writeBase64" }>; full: string }>): Promise<void> {
  const data: string | Buffer = fixture.op === "write" ? fixture.content : Buffer.from(fixture.data, "base64");
  await fs.writeFile(full, data);
  if (fixture.mode !== undefined) await fs.chmod(full, fixture.mode);
}

/**
 * Applies one declarative fixture operation.
 *
 * @param fixture - Operation to apply.
 * @param root - Sandbox root.
 * @returns Resolves once the fixture exists.
 */
async function applyFixture(fixture: Exclude<FixtureOp, { op: "tool" | "job" }>, root: string): Promise<void> {
  const full: string = path.join(root, fixture.path);
  if (fixture.op === "mkdir") {
    await fs.mkdir(full, { recursive: true });
    return;
  }
  await fs.mkdir(path.dirname(full), { recursive: true });
  if (fixture.op === "chmod") {
    await fs.chmod(full, fixture.mode);
    return;
  }
  if (fixture.op === "utimes") {
    await fs.utimes(full, new Date(fixture.atime), new Date(fixture.mtime));
    return;
  }
  if (fixture.op === "symlink") {
    await fs.symlink(fixture.target, full);
    return;
  }
  await writeFixture({ fixture, full });
}

/**
 * Finds a registered tool by name.
 *
 * @param editor - Registered tool editor.
 * @param name - Tool name.
 * @returns The tool.
 */
function sessionTool(editor: FakeEditor, name: string): SessionTool {
  const found: readonly SessionTool[] = editor.tools.filter((tool: SessionTool): boolean => tool.name === name);
  if (found.length !== 1) throw new Error(`conformance tool is not registered once: ${name}`);
  return found[0] as SessionTool;
}

/**
 * Executes one already-selected tool and normalizes background jobs.
 *
 * @remarks
 * Background handles are waited through the registered job tool.
 *
 * @param name - Tool name.
 * @param input - Raw input.
 * @param editor - Registered tool editor.
 * @param context - Tool context shared with the job wait.
 * @returns The rendered result.
 */
const executeRendered = async (name: string, input: unknown, editor: FakeEditor, context: FakeToolContext): Promise<RenderedToolResult> => {
  const rendered: RenderedToolResult = await sessionTool(editor, name).execute(input, context) as RenderedToolResult;
  if (rendered.metadata.background !== true) return rendered;
  const jobId: unknown = (JSON.parse(rendered.content) as { jobId?: unknown }).jobId;
  if (typeof jobId !== "string") throw new TypeError(`background result has no job id: ${rendered.content}`);
  return await sessionTool(editor, "job").execute({ id: jobId, wait: true }, context) as RenderedToolResult;
};

/**
 * Replaces runtime tokens in strings, arrays, and plain input objects.
 *
 * @param value - Raw manifest value.
 * @param root - Sandbox root.
 * @param tokens - Runtime token values.
 * @returns Value with runtime tokens resolved.
 */
function resolveString(value: string, root: string, tokens: RuntimeTokens): string {
  const entries: Record<string, string> = { "{{uidText}}": String(process.getuid?.() ?? 0), "{{gidText}}": String(process.getgid?.() ?? 0), "{{user}}": os.userInfo().username, "{{root}}": root, "{{job}}": tokens.job, "{{base}}": tokens.base, "{{tlsBase}}": tokens.tlsBase };
  return Object.entries(entries).reduce((text: string, [token, replacement]: readonly [string, string]) : string => text.replaceAll(token, replacement), value);
}

/**
 * Resolves tokens in every string value of a record.
 *
 * @param value - Record to traverse.
 * @param root - Sandbox root.
 * @param tokens - Runtime token values.
 * @returns A record with tokens resolved.
 */
function resolveRecord(value: object, root: string, tokens: RuntimeTokens): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).map(([key, entry]) : [string, unknown] => [key, resolveTokens(entry, root, tokens)]));
}

/**
 * Recursively resolves runtime tokens in a manifest value.
 *
 * @param value - Raw manifest value.
 * @param root - Sandbox root.
 * @param tokens - Runtime token values.
 * @returns Value with runtime tokens resolved.
 */
function resolveTokens(value: unknown, root: string, tokens: RuntimeTokens): unknown {
  if (typeof value === "string") return NUMERIC_TOKENS[value] ?? resolveString(value, root, tokens);
  if (Array.isArray(value)) return value.map((entry: unknown) : unknown => resolveTokens(entry, root, tokens));
  if (value !== null && typeof value === "object") return resolveRecord(value, root, tokens);
  return value;
}

/**
 * Starts the plugin against a fresh root and applies the manifest fixtures.
 *
 * @param manifest - Tool manifest.
 * @returns The started session.
 */
export async function createSession(manifest: ConformanceManifest): Promise<ConformanceSession> {
  const root: string = await makeRoot(`fs-conformance-${manifest.tool}-`);
  runtimeRoots().push(root);
  const harness = makePluginHarness(root, manifest.options === undefined ? {} : { ...manifest.options });
  const dispose: unknown = await plugin.setup(harness.context as never);
  const tokens: RuntimeTokens = { job: "", base: "", tlsBase: "" };
  const servers: { close: (callback: () => void) => void }[] = [];
  if (manifest.server === true) {
    /**
     * Serves the fixed HTTP fixture routes.
     *
     * @param request - Incoming request.
     * @param response - Response to complete.
     */
    const handler = (request: IncomingMessage, response: ServerResponse) : void => {
      if (request.url === "/text") { response.writeHead(200, { "content-type": "text/plain" }); response.end("hello\n"); return; }
      if (request.url === "/redirect") { response.writeHead(302, { location: "/text" }); response.end(); return; }
      response.writeHead(404, { "content-type": "text/plain" }); response.end("nope\n");
    };
    const http = createServer(handler);
    await new Promise<void>((resolve) : void => { http.listen(0, "127.0.0.1", () : void => resolve()); });
    servers.push(http);
    tokens.base = `http://127.0.0.1:${String((http.address() as AddressInfo).port)}`;
    const key = await fs.readFile(new URL("./fixtures/key.pem", import.meta.url));
    const cert = await fs.readFile(new URL("./fixtures/cert.pem", import.meta.url));
    setDefaultCACertificates([...rootCertificates, cert.toString("utf8")]);
    const https = createHttpsServer({ key, cert }, handler);
    await new Promise<void>((resolve) : void => { https.listen(0, "127.0.0.1", () : void => resolve()); });
    servers.push(https);
    tokens.tlsBase = `https://127.0.0.1:${String((https.address() as AddressInfo).port)}`;
  }
  for (const fixture of manifest.setup ?? []) {
    if (fixture.op === "tool") await executeRendered(fixture.tool, resolveTokens(fixture.input, root, tokens), harness.editor, makeToolContext());
    else if (fixture.op === "job") {
      const handle: RenderedToolResult = await sessionTool(harness.editor, fixture.tool).execute({ ...fixture.input, background: true }, makeToolContext()) as RenderedToolResult;
      tokens.job = String((JSON.parse(handle.content) as { jobId?: unknown }).jobId);
      await sessionTool(harness.editor, "job").execute({ id: tokens.job, wait: true }, makeToolContext());
    } else await applyFixture(fixture, root);
  }

  /**
   * Runs one case through the real registered tool.
   *
   * @param item - Case to run.
   * @returns Normalized result.
   */
  async function run(item: ConformanceCase): Promise<ConformanceResult> {
    const start: number = harness.permissionRequests.length;
    const originalAssert = harness.context.permission.assert;
    if (item.deny === true) {
      harness.context.permission.assert = async (request) : Promise<void> => {
        harness.permissionRequests.push(request);
        throw new Error("permission denied by conformance");
      };
    }
    const context: FakeToolContext = makeToolContext();
    try {
      /**
       *
       */
      /**
       * Invokes the tool under the optional manifest runtime.
       *
       * @returns The rendered result.
       */
      const invoke = async () : Promise<RenderedToolResult> => item.pipeInput === undefined
        ? await executeRendered(manifest.tool, resolveTokens(item.input, root, tokens), harness.editor, context)
        : await executeRendered("pipe", { input: item.pipeInput, stages: [{ tool: manifest.tool, args: resolveTokens(item.input, root, tokens) }] }, harness.editor, context);
      const rendered: RenderedToolResult = manifest.env === undefined ? await invoke() : await withRuntime({ ...getRuntime(), env: { ...getRuntime().env, ...Object.fromEntries(Object.entries(manifest.env).map(([key, value]) : [string, string] => [key, resolveString(value, root, tokens)])) } }, invoke);
      return {
        content: rendered.content,
        metadata: rendered.metadata,
        outcome: { rejected: false, failure: { error: undefined, requests: harness.permissionRequests.slice(start) } },
      };
    } catch (error: unknown) {
      return {
        content: "",
        metadata: {},
        outcome: { rejected: true, failure: { error, requests: harness.permissionRequests.slice(start) } },
      };
    } finally {
      harness.context.permission.assert = originalAssert;
    }
  }

  /**
   * Disposes the plugin and removes its root.
   *
   * @returns Resolves when cleanup is complete.
   */
  const cleanup = async (): Promise<void> => {
    if (typeof dispose === "function") (dispose as () => void)();
    for (const server of servers) await new Promise<void>((resolve) : void => { server.close(() : void => resolve()); });
    await fs.rm(root, { recursive: true, force: true });
  };
  return { root, editor: harness.editor, run, cleanup };
}
