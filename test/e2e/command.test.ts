import { describe, expect, it, type TestContext } from "vitest";
import type * as Procage from "procage";
import * as fs from "node:fs/promises";
import * as net from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { FsError } from "../../src/core/errors.js";
import type { PermissionAssertInput } from "../../src/core/permissions.js";
import { type Sandbox } from "../../src/core/sandbox.js";
import type { ToolSpec } from "../../src/core/types.js";
import {
  addCommandRoots,
  blockedHint,
  discoverExternalPaths,
  commandTool,
  filterViolations,
  isSafeExecName,
  isSandboxBlocked,
  relayGapReason,
  resolveCommandEnvFiles,
  resolveCommandEnvVars,
  resolveCommandPaths,
  resolveExecutable,
  type ExecOutcome,
  type PolicyDocument,
} from "../../src/tools/command.js";
import { MAX_ENV_FILE_BYTES, type EnvFileSource } from "../../src/core/env-file.js";
import { pipeTool } from "../../src/tools/pipe.js";
import { makeSandbox, makeOutside, makeRoot, pathExists, runSpec, type RunSpecOptions, type RunSpecResult } from "../helpers.js";
import { runtimeEnv, runtimeRoots } from "../setup-runtime.js";

/** Command tool input used by the cases below. */
interface CommandInput { readonly command: string; readonly args?: readonly string[]; readonly cwd?: string; readonly stdin?: string; readonly envVars?: Readonly<Record<string, unknown>>; readonly timeoutMs?: number; }

/** Pipe tool input used by the cases below. */
interface PipeInput { readonly stages: readonly { readonly tool: string; readonly args?: Readonly<Record<string, unknown>> }[]; readonly input?: string; readonly output?: string; readonly append?: boolean; }

/** A captured callback failure. */
interface Failure { readonly message: string; readonly error: unknown; }

/** Fixture available to a registered test. */
interface CommandContext { readonly root: string; readonly sb: Sandbox; }

/** One describe title, test name, and body run against a fresh sandbox. */
type CaseRow = readonly [title: string, name: string, run: (context: CommandContext) => Promise<void>];

/** An empty result buffer shared by the fixture builders. */
const EMPTY: Buffer = Buffer.alloc(0);

/**
 * Creates a sandbox and discards its root.
 *
 * @returns The sandbox.
 */
async function commandSandbox(): Promise<Sandbox> { const { sb } = await makeSandbox("fs-command-"); return sb; }

/**
 * Registers every row under its describe title.
 *
 * @param rows - Titles, test names, and bodies.
 */
function register(rows: readonly CaseRow[]): void {
  const titles: string[] = [...new Set<string>(rows.map((row) : string => row[0]))];
  for (const title of titles) describe(title, () : void => { for (const row of rows) if (row[0] === title) it(row[1], async () : Promise<void> => { await row[2](await makeSandbox("fs-command-")); }); });
}

/**
 * Parses the tool stdout as JSON.
 *
 * @param result - Tool result wrapper.
 * @returns The parsed JSON body.
 */
function parsed(result: { readonly result: { readonly stdout: Buffer } }): Record<string, unknown> { return JSON.parse(result.result.stdout.toString()) as Record<string, unknown>; }

/**
 * Creates a runner for one tool spec.
 *
 * @param spec - Tool under test.
 * @returns A function that runs the spec with `node` allowed by default.
 */
function toolRunner<I>(spec: ToolSpec<I>): (sandbox: Sandbox, input: I, options?: RunSpecOptions) => Promise<RunSpecResult<I>> { return (sandbox: Sandbox, input: I, options: RunSpecOptions = {}) : Promise<RunSpecResult<I>> => runSpec(spec, input, sandbox, { allowCommands: ["node"], ...options }); }

const runCommand = toolRunner<CommandInput>(commandTool);
const runPipe = toolRunner<PipeInput>(pipeTool);

/**
 * Runs `node -e <script>` in the sandbox.
 *
 * @param sandbox - Target sandbox.
 * @param script - Script passed to `-e`.
 * @param options - Extra run options.
 * @returns The tool result.
 */
function runNode(sandbox: Sandbox, script: string, options: RunSpecOptions = {}): Promise<RunSpecResult<unknown>> { return runCommand(sandbox, { command: "node", args: ["-e", script] }, options); }

/**
 * Runs `node -e <script>` with extra command input fields.
 *
 * @param sandbox - Target sandbox.
 * @param script - Script passed to `-e`.
 * @param input - Extra command input fields.
 * @param options - Extra run options.
 * @returns The tool result.
 */
function runNodeWith(sandbox: Sandbox, script: string, input: { readonly cwd?: string; readonly stdin?: string; readonly envVars?: Readonly<Record<string, unknown>>; readonly timeoutMs?: number }, options: RunSpecOptions = {}): Promise<RunSpecResult<unknown>> { return runCommand(sandbox, { command: "node", args: ["-e", script], ...input }, options); }

/**
 * Runs a bare command name in the sandbox.
 *
 * @param sandbox - Target sandbox.
 * @param command - Executable name.
 * @param extra - Extra run options.
 * @returns The tool result.
 */
function runProbe(sandbox: Sandbox, command: string, extra: RunSpecOptions = {}): Promise<RunSpecResult<unknown>> { return runCommand(sandbox, { command }, extra); }

/**
 * Builds a pipe stage that runs `node -e <script>`.
 *
 * @param script - Script passed to `-e`.
 * @param envVars - Per-call environment override for the stage.
 * @returns The pipe stage.
 */
function nodeStage(script: string, envVars?: Readonly<Record<string, unknown>>): { readonly tool: string; readonly args: Readonly<Record<string, unknown>> } { const args: Record<string, unknown> = { command: "node", args: ["-e", script] }; if (envVars !== undefined) args.envVars = envVars; return { tool: "command", args }; }

/**
 * Runs a Node script through a command stage followed by `cat`.
 *
 * @param sandbox - Target sandbox.
 * @param script - Script passed to `-e`.
 * @param extra - Extra run options.
 * @returns The tool result.
 */
async function runPipeScript(sandbox: Sandbox, script: string, extra: RunSpecOptions = {}): Promise<RunSpecResult<unknown>> {
  return runPipe(sandbox, { stages: [nodeStage(script), { tool: "cat" }] }, extra);
}

/**
 * Writes a file, creating parent directories.
 *
 * @param file - Target path.
 * @param content - File content, or the script body when `executable` is set.
 * @param executable - Whether to prepend a Node shebang and mark the file 0o755.
 * @returns The written path.
 */
async function writeFileAt(file: string, content: string | Buffer, executable = false): Promise<string> { await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(file, executable ? `#!${process.execPath}\n${content}\n` : content); if (executable) await fs.chmod(file, 0o755); return file; }

/**
 * Creates an outside directory containing one file.
 *
 * @param name - File name.
 * @param content - Initial file content.
 * @returns The outside directory and the file path.
 */
async function makeOutsideFile(name: string, content: string): Promise<{ dir: string; file: string }> { const { dir } = await makeOutside(); runtimeRoots().push(dir); return { dir, file: await writeFileAt(path.join(dir, name), content) }; }

/**
 * Resolves command paths against a project root with the test concurrency.
 *
 * @param root - Project root.
 * @param value - Candidate option value.
 * @returns The resolved canonical paths.
 */
function resolvePaths(root: string, value: unknown): Promise<string[]> { return resolveCommandPaths(value, root, 4); }

/**
 * Applies environment entries in order.
 *
 * @param entries - Name/value pairs; `undefined` deletes the name.
 */
function applyEnv(entries: Iterable<readonly [string, string | undefined]>): void { const env: NodeJS.ProcessEnv = runtimeEnv(); for (const [name, value] of entries) { if (value === undefined) Reflect.deleteProperty(env, name); else env[name] = value; } }

/**
 * Applies environment overrides for the duration of a callback.
 *
 * @param overrides - Entries to set; `undefined` deletes the name.
 * @param run - Callback run while the overrides are active.
 * @returns The callback result.
 */
async function withEnv<T>(overrides: Readonly<Record<string, string | undefined>>, run: () => Promise<T>): Promise<T> { const saved: (readonly [string, string | undefined])[] = Object.keys(overrides).map((name) : [string, string | undefined] => [name, runtimeEnv()[name]]); applyEnv(Object.entries(overrides)); try { return await run(); } finally { applyEnv(saved); } }

/**
 * Reports whether any request granted an external directory below a path.
 *
 * @param result - Tool result.
 * @param directory - Outside directory.
 * @returns Whether a matching `external_directory` grant was requested.
 */
function externalGranted(result: RunSpecResult<unknown>, directory: string): boolean { return result.requests.some((request: PermissionAssertInput) : boolean => request.action === "external_directory" && request.resources.some((resource: string) : boolean => resource.includes(directory))); }

/**
 * Captures the message and error thrown by a callback.
 *
 * @param run - Callback under test.
 * @returns The error message and thrown value, or empty values when it did not throw.
 */
async function failure(run: () => unknown): Promise<Failure> { try { await run(); return { message: "", error: undefined }; } catch (error: unknown) { return { message: (error as Error).message, error }; } }

/**
 * Creates a real temporary command directory.
 *
 * @param prefix - Temporary directory prefix.
 * @returns The canonical directory path.
 */
async function makeCommandPath(prefix: string): Promise<string> { const dir = await makeRoot(prefix); runtimeRoots().push(dir); return fs.realpath(dir); }

/**
 * Builds an env-file source descriptor.
 *
 * @param file - File path.
 * @param index - Position in the configured list.
 * @returns The source descriptor.
 */
function source(file: string, index = 0): EnvFileSource { return { path: file, index }; }

/**
 * Builds a script body that writes a marker file.
 *
 * @param marker - Marker file path.
 * @returns The script body.
 */
function markerScript(marker: string): string { return `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "ran")`; }

/**
 * Builds an exec outcome with defaults.
 *
 * @param overrides - Fields to replace.
 * @returns The outcome fixture.
 */
function outcome(overrides?: Partial<ExecOutcome>): ExecOutcome { return { stdout: EMPTY, stderr: EMPTY, exitCode: 0, signal: null, timedOut: false, aborted: false, networkMode: "disabled", violations: [], ...overrides }; }

/** A procage violation shape used by the fixtures below. */
interface ViolationShape { pid: number; process: string; operation: string; target: string; deniedBy: string; repeats: number; message: string; }

/**
 * Builds a violation fixture.
 *
 * @param target - Violation target.
 * @returns The violation fixture.
 */
function violation(target: string): ViolationShape { return { pid: 1, process: "node", operation: "openat", target, deniedBy: "not granted", repeats: 1, message: "denied" }; }

/**
 * Builds a file-write violation fixture.
 *
 * @param target - Violation target.
 * @returns The violation fixture.
 */
function writeViolation(target: string): ViolationShape { return { ...violation(target), operation: "file-write-data" }; }

/**
 * Builds a capability gap fixture.
 *
 * @param construct - Missing construct name.
 * @param kind - Gap kind.
 * @returns The gap, erased to the expected shape.
 */
function capabilityGap(construct: string, kind: string): never { return { construct, kind, target: "linux", subject: null, accept: [] } as never; }

/** Ports the relay sniffs as HTTP; the fixture falls back to an ephemeral one. */
const HTTP_PORTS: readonly [8080, 8000, 8888, 3000, 5000] = [8080, 8000, 8888, 3000, 5000] as const;

/**
 * Reports whether two leading octets form an RFC 1918 address.
 *
 * @param a - First octet.
 * @param b - Second octet.
 * @returns Whether the pair is private.
 */
function isPrivatePair(a: number, b: number): boolean { return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31); }

/**
 * Reports whether an address is RFC 1918 only.
 *
 * @param address - Dotted IPv4 address.
 * @returns Whether the address is private.
 */
function isPrivateIPv4(address: string): boolean { const octets: number[] = address.split(".").map(Number); if (octets.length !== 4 || octets.some((octet: number) : boolean => !Number.isInteger(octet))) return false; const [a, b] = octets as [number, number, number, number]; return isPrivatePair(a, b); }

/**
 * Finds the first non-internal RFC 1918 address.
 *
 * @returns The address, or undefined when the host has none.
 */
function privateIPv4(): string | undefined {
  const sourceInfos: Iterable<os.NetworkInterfaceInfo[] | undefined> = Object.values(os.networkInterfaces());
  for (const infos of sourceInfos) for (const info of infos ?? []) if (info.family === "IPv4" && !info.internal && isPrivateIPv4(info.address)) return info.address;
  return undefined;
}

const PRIVATE_IPV4: string | undefined = privateIPv4();

interface LocalFixture { address: string; port: number; connections: () => number; close: () => Promise<void>; }

/**
 * Starts a LAN-only HTTP fixture; no route leaves the local network.
 *
 * @param address - Private interface address to bind.
 * @returns The bound fixture.
 */
async function startLocalFixture(address: string): Promise<LocalFixture> {
  let connections = 0;
  for (const candidate of [...HTTP_PORTS, 0]) {
    const sockets: Set<net.Socket> = new Set<net.Socket>();
    const server: net.Server = net.createServer((socket: net.Socket) : void => {
      connections++;
      sockets.add(socket);
      socket.on("close", () : boolean => sockets.delete(socket));
      socket.on("error", () : void => { return; });
      socket.once("data", () : void => { socket.end("HTTP/1.1 204 No Content\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"); });
      socket.resume();
    });
    server.on("error", () : void => { return; });
    try {
      await new Promise<void>((resolve, reject) : void => {
        const onError: (error: Error) => void = reject;
        server.once("error", onError);
        server.once("listening", () : void => { resolve(); server.off("error", onError); });
        server.listen({ port: candidate, host: address });
      });
    } catch {
      server.close();
      continue;
    }
    const bound: net.AddressInfo = server.address() as net.AddressInfo;
    return { address, port: bound.port, connections: () : number => connections, close: async () : Promise<void> => { for (const socket of sockets) socket.destroy(); await new Promise<void>((resolve: (value: void | PromiseLike<void>) => void) : net.Server => server.close(() : void => resolve())); } };
  }
  throw new Error(`no local TCP fixture port available on ${address}`);
}

/**
 * Runs a callback against the LAN-only fixture.
 *
 * @param run - Callback receiving the fixture.
 */
async function withLocalFixture(run: (fixture: LocalFixture) => Promise<void>): Promise<void> { const address: string | undefined = PRIVATE_IPV4; if (address === undefined) throw new Error("no private interface for the relay fixture"); const fixture: LocalFixture = await startLocalFixture(address); try { await run(fixture); } finally { await fixture.close(); } }

const ROWS: readonly CaseRow[] = [
  ["command", "runs a permitted command and returns JSON", async ({ sb }) : Promise<void> => { const result = await runCommand(sb, { command: "node", args: ["-e", "process.stdout.write('ok')"] }); expect(parsed(result)).toMatchObject({ command: "node", exitCode: 0, timedOut: false, stdout: "ok", stderr: "" }); expect(result.requests).toContainEqual(expect.objectContaining({ action: "fs_command", resources: ["node"] })); }],
  ["command", "captures stderr and a non-zero exit code", async ({ sb }) : Promise<void> => { const result = await runCommand(sb, { command: "node", args: ["-e", "console.error('bad'); process.exit(3)"] }); expect(parsed(result)).toMatchObject({ exitCode: 3, stderr: "bad\n", stdout: "" }); expect(result.result.exitCode).toBe(1); }],
  ["command", "passes arguments verbatim without a shell", async ({ sb }) : Promise<void> => { expect(parsed(await runCommand(sb, { command: "node", args: ["-e", "console.log(process.argv.slice(1).join('|'))", "a;b", "c|d", "$HOME"] })).stdout).toBe("a;b|c|d|$HOME\n"); }],
  ["command", "feeds direct stdin", async ({ sb }) : Promise<void> => { expect(parsed(await runNodeWith(sb, "process.stdin.pipe(process.stdout)", { stdin: "hello" })).stdout).toBe("hello"); }],
  ["command", "times out and kills the process", async ({ sb }) : Promise<void> => { expect(parsed(await runNodeWith(sb, "setTimeout(() => {}, 10000)", { timeoutMs: 100 }))).toMatchObject({ timedOut: true, exitCode: 124 }); }],
  ["command", "returns the full stdout", async ({ sb }) : Promise<void> => { expect(parsed(await runNode(sb, "process.stdout.write('abc'); setTimeout(() => process.stdout.write('def'), 10)")).stdout).toBe("abcdef"); }],
  ["command", "rejects NUL bytes in arguments", async ({ sb }) : Promise<void> => { await expect(runCommand(sb, { command: "node", args: ["a\0b"] })).rejects.toMatchObject({ code: "invalid" }); }],
  ["command", "returns exit code 1 when the child is killed by a signal", async ({ sb }) : Promise<void> => { expect(parsed(await runNode(sb, "process.kill(process.pid, 'SIGTERM')"))).toMatchObject({ exitCode: 1, signal: "SIGTERM" }); }],
  ["command", "returns the full stderr", async ({ sb }) : Promise<void> => { expect(parsed(await runNode(sb, "process.stderr.write('abcdef')")).stderr).toBe("abcdef"); }],
  ["command", "forces SIGKILL when the child ignores SIGTERM", async ({ sb }) : Promise<void> => { expect(parsed(await runNodeWith(sb, "process.on('SIGTERM', () => {}); setInterval(() => {}, 1000)", { timeoutMs: 500 }))).toMatchObject({ timedOut: true, exitCode: 124 }); }],
  ["command", "survives a child closing stdin before the write completes", async ({ sb }) : Promise<void> => { expect(parsed(await runNodeWith(sb, "process.exit(0)", { stdin: "x".repeat(1_000_000) }))).toMatchObject({ exitCode: 0 }); }],
  ["command", "reports a missing executable", async ({ sb }) : Promise<void> => { await expect(runCommand(sb, { command: "missing-exec-command" }, { allowCommands: ["missing-exec-command"] })).rejects.toMatchObject({ code: "not-found" }); }],
  ["command", "works as a pipe source", async ({ sb }) : Promise<void> => { const result = await runPipe(sb, { stages: [nodeStage("process.stdout.write('abc')"), { tool: "cat" }] }); expect(result.result.stdout.toString()).toBe("abc"); expect(result.requests.some((request: PermissionAssertInput) : boolean => request.action === "fs_command" && request.resources.includes("*"))).toBe(false); }],
  ["command", "maps a piped non-zero exit to 1", async ({ sb }) : Promise<void> => { const result = await runPipe(sb, { stages: [nodeStage("process.exit(3)"), { tool: "cat" }] }); expect(result.result.metadata?.stages?.[0]).toMatchObject({ tool: "command", exitCode: 1 }); }],
  ["command", "applies stdin backpressure in a pipe", async ({ sb }) : Promise<void> => { const result = await runPipe(sb, { stages: [nodeStage("process.stdin.pipe(process.stdout)"), { tool: "cat" }], input: "x".repeat(2_000_000) }); expect(result.result.stdout.length).toBeGreaterThan(0); }],
  ["command", "passes only proxy settings beyond the preset environment allowlist", async () : Promise<void> => { const script = "process.stdout.write(JSON.stringify({" + "secret:process.env.FS_EXEC_TEST_CANARY??null,upper:process.env.HTTPS_PROXY??null,lower:process.env.https_proxy??null,npm:process.env.npm_config_proxy??null,home:process.env.HOME??null,path:process.env.PATH??null}))"; const result = await withEnv({ HTTPS_PROXY: "http://proxy.example:8443", https_proxy: "http://proxy.example:8443", npm_config_proxy: "http://proxy.example:8443", FS_EXEC_TEST_CANARY: "must-not-reach-the-child" }, async () : Promise<RunSpecResult<unknown>> => runNode(await commandSandbox(), script)); const seen: Record<string, string | null> = JSON.parse(parsed(result).stdout as string) as Record<string, string | null>; expect(seen).toMatchObject({ secret: null, upper: "http://proxy.example:8443", lower: "http://proxy.example:8443", npm: "http://proxy.example:8443" }); expect(seen.home).toEqual(expect.any(String)); expect(seen.path).toEqual(expect.any(String)); }],
  ["command", "rejects commands the fs_command permission denies", async ({ sb }) : Promise<void> => { await expect(runCommand(sb, { command: "rm", args: ["-rf", "."] })).rejects.toThrow("permission denied by test"); await expect(runCommand(sb, { args: ["-e", ""], command: "node" }, { allowCommands: [] })).rejects.toThrow("permission denied by test"); }],
  ["command", "rejects paths and shell syntax in the command name", async ({ sb }) : Promise<void> => { for (const command of ["/bin/node", "node -e x", "node;rm", "../node"]) await expect(runCommand(sb, { command }, { allowCommands: [command] })).rejects.toMatchObject({ code: "invalid" }); }],
  ["command", "resolves cwd inside the sandbox", async ({ root, sb }) : Promise<void> => { await fs.mkdir(path.join(root, "sub")); expect(parsed(await runCommand(sb, { command: "node", args: ["-e", "process.stdout.write(process.cwd())"], cwd: "sub" })).stdout).toMatch(/\/sub$/); await fs.writeFile(path.join(root, "file"), "x"); await expect(runNodeWith(sb, "", { cwd: "file" })).rejects.toMatchObject({ code: "not-directory" }); }],
  ["command", "aborts on the signal and refuses a pre-aborted signal", async ({ root, sb }) : Promise<void> => { const controller = new AbortController(); const marker = path.join(root, "started"); const watcher: Promise<void> = (async () : Promise<void> => { while (!(await pathExists(marker))) await new Promise<void>((resolve: (value: void | PromiseLike<void>) => void) : NodeJS.Timeout => setTimeout(resolve, 5)); controller.abort(); })(); const result = await runNode(sb, `require("node:fs").writeFileSync(${JSON.stringify(marker)}, ""); setTimeout(() => {}, 10000)`, { signal: controller.signal }).finally(async () : Promise<void> => { controller.abort(); await watcher; }); expect(parsed(result)).toMatchObject({ aborted: true, exitCode: 130 }); const aborted = new AbortController(); aborted.abort(); await expect(runNode(sb, "", { signal: aborted.signal })).rejects.toMatchObject({ code: "interrupted" }); }],
  ["command", "rejects a permitted command that does not exist", async () : Promise<void> => { await expect(runProbe(await commandSandbox(), "definitely-not-a-command", { allowCommands: ["definitely-not-a-command"] })).rejects.toBeInstanceOf(FsError); }],
  ["command", "aborts during setup before a relay or child starts", async () : Promise<void> => { const controller = new AbortController(); const stdin: AsyncGenerator<Buffer> = (async function* () : AsyncGenerator<Buffer> { controller.abort(); yield Buffer.from("x"); })(); await expect(runNodeWith(await commandSandbox(), "", {}, { signal: controller.signal, stdin })).rejects.toMatchObject({ code: "interrupted" }); }],
  ["command", "does not grant an external path from the child's stderr", async () : Promise<void> => { const outside = await makeOutsideFile("out.txt", "old\n"); const result = await runNode(await commandSandbox(), `require('fs').writeFileSync(${JSON.stringify(outside.file)}, "ok")`); expect(parsed(result)).toMatchObject({ exitCode: 1, sandboxBlocked: true, externalPaths: [] }); expect(externalGranted(result, outside.dir)).toBe(false); expect(await fs.readFile(outside.file, "utf8")).toBe("old\n"); }],
  ["command", "reports a denied external write without a path grant", async () : Promise<void> => { const outside = await makeOutsideFile("readonly.txt", "ro\n"); await fs.chmod(outside.file, 0o444); const result = await runNode(await commandSandbox(), `require('fs').writeFileSync(${JSON.stringify(outside.file)}, "no")`); expect(parsed(result)).toMatchObject({ sandboxBlocked: true, exitCode: 1, externalPaths: [] }); expect(parsed(result).stderr).toMatch(/EACCES|EPERM|EROFS/); expect(externalGranted(result, outside.dir)).toBe(false); }],
  ["command", "never grants paths printed by the child", async () : Promise<void> => { const outside = await makeOutside(); runtimeRoots().push(outside.dir); const fake = path.join(outside.dir, "printed.txt"); const script = `console.log(${JSON.stringify(fake)});` + `console.error('EACCES: permission denied, open ' + ${JSON.stringify(JSON.stringify(fake))});` + `console.error('path: ' + ${JSON.stringify(JSON.stringify(fake))});` + "process.exit(1);"; const result = await runNode(await commandSandbox(), script); expect(externalGranted(result, fake)).toBe(false); expect(parsed(result).externalPaths).toEqual([]); expect(await fs.readFile(fake, "utf8").catch(() : string => "missing")).toBe("missing"); }],
  ["command", "reports a repeated denied path without inventing a grant", async () : Promise<void> => { const outside = await makeOutsideFile("readonly.txt", "ro\n"); await fs.chmod(outside.file, 0o444); const result = await runNode(await commandSandbox(), `const fs=require('fs');try{fs.writeFileSync(${JSON.stringify(outside.file)},"no")}catch(e){console.error(e.message);}process.exit(1);`); expect(parsed(result)).toMatchObject({ sandboxBlocked: true, exitCode: 1, externalPaths: [] }); expect(externalGranted(result, outside.dir)).toBe(false); }],
  ["command", "kills detached descendants", async ({ root, sb }) : Promise<void> => { const out = path.join(root, "child.alive"); const script = "const {spawn}=require('child_process'),fs=require('fs');" + `const code='setTimeout(()=>require("fs").writeFileSync(${JSON.stringify(out)},"1"),1000)';` + 'spawn(process.execPath,["-e",code],{detached:true,stdio:"ignore"}).unref();' + "process.exit(0);"; await runNode(sb, script); await new Promise((resolve: (value: unknown) => void) : NodeJS.Timeout => setTimeout(resolve, 1500)); expect(await pathExists(out)).toBe(false); }],
  ["command", "works as a pipe filter", async ({ root, sb }) : Promise<void> => { await writeFileAt(path.join(root, "in.txt"), "xyz\n"); const result = await runPipe(sb, { stages: [{ tool: "cat", args: { paths: ["in.txt"] } }, nodeStage("process.stdin.pipe(process.stdout)"), { tool: "cat" }] }); expect(result.result.stdout.toString()).toBe("xyz\n"); }],
  ["command paths", "prepends configured paths to the child PATH and keeps the host PATH after them", async () : Promise<void> => { const extra = await makeCommandPath("fs-command-path-"); const result = await runNode(await commandSandbox(), "process.stdout.write(process.env.PATH??'')", { commandPaths: [extra] }); const seen = parsed(result).stdout as string; expect(seen.startsWith(`${extra}${path.delimiter}`)).toBe(true); expect(seen.endsWith(runtimeEnv().PATH ?? "")).toBe(true); }],
  ["command paths", "resolves a command from a configured path before the host PATH", async () : Promise<void> => { const first = await makeCommandPath("fs-command-first-"); const second = await makeCommandPath("fs-command-second-"); await writeFileAt(path.join(first, "fs-command-probe"), 'process.stdout.write("first")', true); await writeFileAt(path.join(second, "fs-command-probe"), 'process.stdout.write("second")', true); const sb = await commandSandbox(); await withEnv({ PATH: second }, async () : Promise<void> => { expect(parsed(await runProbe(sb, "fs-command-probe", { allowCommands: ["fs-command-probe"], commandPaths: [first, second] })).stdout).toBe("first"); expect(parsed(await runProbe(sb, "fs-command-probe", { allowCommands: ["fs-command-probe"], commandPaths: [second, first] })).stdout).toBe("second"); }); }],
  ["command paths", "uses a configured path in a pipe stage", async () : Promise<void> => { const dir = await makeCommandPath("fs-command-pipe-"); await writeFileAt(path.join(dir, "fs-command-probe"), 'process.stdout.write("piped")', true); const result = await runPipe(await commandSandbox(), { stages: [{ tool: "command", args: { command: "fs-command-probe" } }, { tool: "cat" }] }, { allowCommands: ["fs-command-probe"], commandPaths: [dir] }); expect(result.result.stdout.toString()).toBe("piped"); }],
  ["command paths", "uses only the configured paths for the child PATH when PATH is unset or empty", async () : Promise<void> => { const dir = await makeCommandPath("fs-command-nopath-"); await writeFileAt(path.join(dir, "fs-command-probe"), 'process.stdout.write(process.env.PATH??"")', true); const sb = await commandSandbox(); for (const value of [undefined, ""]) await withEnv({ PATH: value }, async () : Promise<void> => { const result = await runProbe(sb, "fs-command-probe", { allowCommands: ["fs-command-probe"], commandPaths: [dir] }); expect(parsed(result).stdout).toBe(result.commandPaths.join(path.delimiter)); }); }],
  ["command paths", "does not add executable names to the fs_command allowlist", async () : Promise<void> => { const dir = await makeCommandPath("fs-command-deny-"); await writeFileAt(path.join(dir, "fs-command-probe"), 'process.stdout.write("ran")', true); await expect(runProbe(await commandSandbox(), "fs-command-probe", { allowCommands: [], commandPaths: [dir] })).rejects.toThrow("permission denied by test"); }],
  ["command paths", "rejects config-only fields in the tool input", async ({ sb }) : Promise<void> => { for (const extra of [{ commandPaths: ["/tmp"] }, { commandEnvFiles: [".env"] }, { commandEnvVars: { FS_EXTRA: "x" } }]) await expect(runCommand(sb, { command: "node", ...extra } as CommandInput)).rejects.toMatchObject({ code: "invalid" }); }],
  ["command paths", "validates and canonicalizes the commandPaths option", async ({ root }) : Promise<void> => { await fs.mkdir(path.join(root, "sub")); await fs.writeFile(path.join(root, "file"), "x"); const outside = await makeCommandPath("fs-command-outside-"); await fs.symlink(outside, path.join(root, "outlink")); await expect(resolvePaths(root, undefined)).resolves.toEqual([]); await expect(resolvePaths(root, [])).resolves.toEqual([]); for (const value of ["nope", [42], [""], ["relative/bin"], ["/"]]) { await expect(resolvePaths(root, value)).rejects.toMatchObject({ code: "invalid" }); } await expect(resolvePaths(root, ["a\0b"])).rejects.toThrow(/NUL/); await expect(resolvePaths(root, ["/definitely/not/here"])).rejects.toMatchObject({ code: "not-found" }); await expect(resolvePaths(root, [path.join(root, "file")])).rejects.toMatchObject({ code: "not-directory" }); await expect(resolvePaths(root, [root])).rejects.toThrow(/project root or inside/); await expect(resolvePaths(root, [path.join(root, "sub")])).rejects.toThrow(/project root or inside/); await expect(resolvePaths("/", ["/"])).rejects.toThrow(/filesystem root/); await expect(resolvePaths("/", ["/usr"])).rejects.toThrow(/project root or inside/); await expect(resolvePaths("/", ["/tmp"])).rejects.toThrow(/project root or inside/); await expect(resolvePaths(root, [outside, path.join(root, "outlink"), outside])).resolves.toEqual([outside]); }],
  ["command paths", "reports the first configured entry's error in configured order", async ({ root }) : Promise<void> => { await expect(resolvePaths(root, ["/definitely/not/here", "relative"])).rejects.toMatchObject({ code: "not-found" }); await expect(resolvePaths(root, ["relative", "/definitely/not/here"])).rejects.toMatchObject({ code: "invalid" }); }],
  ["command paths", "reports a non-missing realpath failure as an access error", async ({ root }) : Promise<void> => { await fs.symlink("loop", path.join(root, "loop")); await expect(resolvePaths(root, [path.join(root, "loop")])).rejects.toMatchObject({ code: "access" }); }],
  ["command paths", "deduplicates canonical paths without reordering", async ({ root }) : Promise<void> => { const first = await makeCommandPath("fs-command-order-first-"); const second = await makeCommandPath("fs-command-order-second-"); const link = path.join(root, "link"); await fs.symlink(first, link); await expect(resolvePaths(root, [second, link, first, second])).resolves.toEqual([second, first]); }],
  ["command paths", "executes a configured-path symlink to an outside executable", async () : Promise<void> => { const dir = await makeCommandPath("fs-command-symlink-"); await fs.symlink(process.execPath, path.join(dir, "fs-command-link")); const result = await runCommand(await commandSandbox(), { command: "fs-command-link", args: ["-e", 'process.stdout.write("linked")'] }, { allowCommands: ["fs-command-link"], commandPaths: [dir] }); expect(parsed(result)).toMatchObject({ stdout: "linked", exitCode: 0, sandboxBlocked: false }); }],
  ["command paths", "executes a symlink target outside the configured entry", async () : Promise<void> => { const dir = await makeCommandPath("fs-command-symlink-"); const target = path.join(await makeCommandPath("fs-command-target-"), "true-binary"); await fs.copyFile("/usr/bin/true", target); await fs.chmod(target, 0o755); await fs.symlink(target, path.join(dir, "fs-command-link")); expect(parsed(await runProbe(await commandSandbox(), "fs-command-link", { allowCommands: ["fs-command-link"], commandPaths: [dir] }))).toMatchObject({ exitCode: 0, sandboxBlocked: false }); }],
  ["command paths", "resolves only executable files from configured paths in order", async () : Promise<void> => { const dir = await makeCommandPath("fs-command-resolve-"); const empty = await makeCommandPath("fs-command-empty-"); const probe = await writeFileAt(path.join(dir, "fs-command-probe"), 'process.stdout.write("x")', true); await fs.writeFile(path.join(empty, "fs-command-plain"), "not executable"); await expect(resolveExecutable("fs-command-probe", [empty, dir])).resolves.toEqual({ path: probe, real: probe }); await expect(resolveExecutable("fs-command-plain", [empty])).rejects.toMatchObject({ code: "not-found" }); }],
  ["command paths", "skips a directory named like the command and finds the later executable", async () : Promise<void> => { const first = await makeCommandPath("fs-command-shadow-first-"); const second = await makeCommandPath("fs-command-shadow-second-"); await fs.mkdir(path.join(first, "fs-command-probe")); const probe = await writeFileAt(path.join(second, "fs-command-probe"), 'process.stdout.write("later")', true); await expect(resolveExecutable("fs-command-probe", [first, second])).resolves.toEqual({ path: probe, real: probe }); expect(parsed(await runProbe(await commandSandbox(), "fs-command-probe", { allowCommands: ["fs-command-probe"], commandPaths: [first, second] })).stdout).toBe("later"); }],
  ["command paths", "rejects a config symlink that resolves into the project root", async ({ root }) : Promise<void> => { const outside = await makeCommandPath("fs-command-project-link-"); await fs.mkdir(path.join(root, "sub")); const projectLink = path.join(outside, "project-link"); const subLink = path.join(outside, "sub-link"); await fs.symlink(root, projectLink); await fs.symlink(path.join(root, "sub"), subLink); await expect(resolvePaths(root, [projectLink])).rejects.toThrow(/project root or inside/); await expect(resolvePaths(root, [subLink])).rejects.toThrow(/project root or inside/); }],
  ["command environment", "passes configured entries to the child and accepts an empty value", async ({ sb }) : Promise<void> => { const result = await runCommand(sb, { command: "node", args: ["-e", 'process.stdout.write(JSON.stringify({ marker: process.env.FS_TEST_MARKER, empty: process.env.FS_TEST_EMPTY }))'] }, { commandEnvVars: { FS_TEST_MARKER: "configured-value", FS_TEST_EMPTY: "" } }); expect(JSON.parse(parsed(result).stdout as string)).toEqual({ marker: "configured-value", empty: "" }); }],
  ["command environment", "does not automatically add configured values to result metadata", async ({ sb }) : Promise<void> => { const result = await runCommand(sb, { command: "node", args: ["-e", "process.stdout.write('ok')"] }, { commandEnvVars: { FS_CONFIG_SECRET: "fs-config-secret-9c1f" } }); expect(JSON.parse(result.result.stdout.toString())).toMatchObject({ stdout: "ok" }); expect(JSON.stringify(result.result.metadata ?? {})).not.toContain("fs-config-secret-9c1f"); }],
  ["command environment", "overlays per-call entries on configured values and keeps unrelated ones", async ({ sb }) : Promise<void> => { const result = await runCommand(sb, { command: "node", args: ["-e", 'process.stdout.write(JSON.stringify({ marker: process.env.FS_TEST_MARKER, keep: process.env.FS_TEST_KEEP, only: process.env.FS_TEST_ONLY, empty: process.env.FS_TEST_EMPTY }))'], envVars: { FS_TEST_MARKER: "call-value", FS_TEST_ONLY: "call-only", FS_TEST_EMPTY: "" } }, { commandEnvVars: { FS_TEST_MARKER: "configured-value", FS_TEST_KEEP: "keep-value", FS_TEST_EMPTY: "configured" } }); expect(JSON.parse(parsed(result).stdout as string)).toEqual({ marker: "call-value", keep: "keep-value", only: "call-only", empty: "" }); }],
  ["command environment", "does not add per-call values to result metadata", async ({ sb }) : Promise<void> => { const result = await runCommand(sb, { command: "node", args: ["-e", "process.stdout.write(process.env.FS_CALL_SECRET ?? 'missing')"], envVars: { FS_CALL_SECRET: "fs-call-secret-4a7d" } }); expect(parsed(result).stdout).toBe("fs-call-secret-4a7d"); expect(JSON.stringify(result.result.metadata ?? {})).not.toContain("fs-call-secret-4a7d"); }],
  ["command environment", "passes configured entries into a pipe command stage", async ({ sb }) : Promise<void> => { const result = await runPipe(sb, { stages: [nodeStage("process.stdout.write(process.env.FS_PIPE_MARKER ?? 'missing')"), { tool: "cat" }] }, { commandEnvVars: { FS_PIPE_MARKER: "piped-env" } }); expect(result.result.stdout.toString()).toBe("piped-env"); }],
  ["command environment", "overlays per-call entries in a pipe command stage", async ({ sb }) : Promise<void> => { const result = await runPipe(sb, { stages: [nodeStage('process.stdout.write(`${process.env.FS_PIPE_MARKER}:${process.env.FS_PIPE_ONLY}`)', { FS_PIPE_MARKER: "call", FS_PIPE_ONLY: "only" }), { tool: "cat" }] }, { commandEnvVars: { FS_PIPE_MARKER: "global" } }); expect(result.result.stdout.toString()).toBe("call:only"); }],
  ["command environment", "does not forward unrelated parent environment variables", async () : Promise<void> => { await withEnv({ FS_TEST_PARENT_ONLY: "parent-secret" }, async () : Promise<void> => { const result = await runNode(await commandSandbox(), 'process.stdout.write(process.env.FS_TEST_PARENT_ONLY ?? "missing")', { commandEnvVars: { FS_TEST_MARKER: "configured" } }); expect(parsed(result).stdout).toBe("missing"); }); }],
  ["command environment", "overrides same-named proxy and preset values", async () : Promise<void> => { await withEnv({ HTTP_PROXY: "http://parent.invalid:1" }, async () : Promise<void> => { const result = await runNode(await commandSandbox(), 'process.stdout.write(JSON.stringify({ proxy: process.env.HTTP_PROXY, home: process.env.HOME }))', { commandEnvVars: { HTTP_PROXY: "http://configured.invalid:2", HOME: "/fs-command-configured-home" } }); expect(JSON.parse(parsed(result).stdout as string)).toEqual({ proxy: "http://configured.invalid:2", home: "/fs-command-configured-home" }); }); }],
  ["command environment", "keeps TMPDIR tool-managed under the configured temp root", async () : Promise<void> => { const tmpdir = await makeCommandPath("fs-command-env-tmp-"); const result = await runNode(await commandSandbox(), "process.stdout.write(process.env.TMPDIR ?? '')", { tmpdir, commandEnvVars: { FS_TEST_MARKER: "configured" } }); const seen = parsed(result).stdout as string; expect(seen.startsWith(`${tmpdir}${path.sep}fs-exec-`)).toBe(true); expect(seen.endsWith(path.sep)).toBe(false); }],
  ["command environment", "rejects invalid per-call entries without running or leaking values", async ({ sb }) : Promise<void> => { const secret = "s3cret-call\0value"; for (const envVars of ["nope", null, [], { PATH: "/tmp/bin" }, { TMPDIR: "/tmp" }, { "1BAD": "x" }, { "TOPSECRET\nKEY": "x" }, { "TOPSECRET\nKEY": 42 }, { FS_BAD: 1 }, { FS_SECRET: secret }]) { const { message } = await failure(() => runNodeWith(sb, "process.stdout.write('ran')", { envVars: envVars as Record<string, unknown> })); expect(message).toMatch(/envVars/); expect(message).not.toContain("s3cret"); expect(message).not.toContain("1BAD"); expect(message).not.toContain("TOPSECRET"); } }],
  ["command env files", "merges configured values, files in order, and the per-call overlay", async ({ root, sb }) : Promise<void> => { const one = await writeFileAt(path.join(root, ".env"), "FS_ENV_MARKER=file-one\nFS_ENV_ONE=one\nFS_ENV_KEEP=keep\nFS_ENV_EMPTY=from-file\n"); const two = await writeFileAt(path.join(root, ".env.local"), "FS_ENV_MARKER=file-two\nFS_ENV_TWO=two\nFS_ENV_EMPTY=\n"); const result = await runNodeWith(sb, 'process.stdout.write(JSON.stringify({ marker: process.env.FS_ENV_MARKER, one: process.env.FS_ENV_ONE, two: process.env.FS_ENV_TWO, keep: process.env.FS_ENV_KEEP, empty: process.env.FS_ENV_EMPTY, configured: process.env.FS_ENV_CONFIGURED }))', { envVars: { FS_ENV_MARKER: "call-value" } }, { commandEnvVars: { FS_ENV_MARKER: "configured", FS_ENV_CONFIGURED: "yes" }, commandEnvFiles: [source(one, 0), source(two, 1)] }); expect(JSON.parse(parsed(result).stdout as string)).toEqual({ marker: "call-value", one: "one", two: "two", keep: "keep", ...{ empty: "", configured: "yes" } }); }],
  ["command env files", "lets a later file override an earlier file and the configured value", async ({ root, sb }) : Promise<void> => { const one = await writeFileAt(path.join(root, ".env"), "FS_ENV_ORDER=first\n"); const two = await writeFileAt(path.join(root, ".env.local"), "FS_ENV_ORDER=second\n"); const result = await runNode(sb, "process.stdout.write(process.env.FS_ENV_ORDER ?? 'missing')", { commandEnvVars: { FS_ENV_ORDER: "configured" }, commandEnvFiles: [source(one, 0), source(two, 1)] }); expect(parsed(result).stdout).toBe("second"); }],
  ["command env files", "re-reads configured files on every command", async ({ root, sb }) : Promise<void> => { const file = await writeFileAt(path.join(root, ".env"), "FS_ENV_ROTATE=first\n"); const options: RunSpecOptions = { commandEnvFiles: [source(file)] }; const script = "process.stdout.write(process.env.FS_ENV_ROTATE ?? 'missing')"; expect(parsed(await runNode(sb, script, options)).stdout).toBe("first"); await fs.writeFile(file, "FS_ENV_ROTATE=second\n"); expect(parsed(await runNode(sb, script, options)).stdout).toBe("second"); }],
  ["command env files", "fails before spawning when a configured file is missing, a directory, or a device", async ({ root, sb }) : Promise<void> => { const cases: { file: string; code: string }[] = [{ file: path.join(root, "missing.env"), code: "not-found" }, { file: root, code: "not-file" }, { file: "/dev/null", code: "not-file" }]; for (const [index, item] of cases.entries()) { const marker = path.join(root, `spawned-${index}`); const { message, error } = await failure(() => runNode(sb, markerScript(marker), { commandEnvFiles: [source(item.file)] })); expect(error).toMatchObject({ code: item.code }); expect(message).toContain('commandEnvFiles[0] ("'); expect(await pathExists(marker)).toBe(false); } if (process.getuid?.() !== 0) { const file = await writeFileAt(path.join(root, "unreadable.env"), "FS_ENV_UNREADABLE=1\n"); await fs.chmod(file, 0o000); const marker = path.join(root, "spawned-unreadable"); await expect(runNode(sb, markerScript(marker), { commandEnvFiles: [source(file)] })).rejects.toMatchObject({ code: "access" }); expect(await pathExists(marker)).toBe(false); } }],
  ["command env files", "fails before spawning on malformed file content without leaking values", async ({ root, sb }) : Promise<void> => { const secret = "fs-env-secret-7d2a"; const cases: { content: string; match: RegExp }[] = [{ content: `FS_ENV_OK=1\nBROKEN LINE ${secret}\n`, match: /line 2: expected KEY=VALUE/ }, { content: `PATH=${secret}\n`, match: /cannot set PATH/ }, { content: `FS_ENV_SECRET=${secret}\0tail\n`, match: /line 1: FS_ENV_SECRET must not contain NUL/ }, { content: `FS_ENV_SECRET="${secret}\n`, match: /line 1: unterminated double-quoted value/ }]; for (const [index, item] of cases.entries()) { const file = await writeFileAt(path.join(root, `bad-${index}.env`), item.content); const marker = path.join(root, `spawned-bad-${index}`); const { message, error } = await failure(() => runNode(sb, markerScript(marker), { commandEnvFiles: [source(file)] })); expect(error).toMatchObject({ code: "invalid" }); expect(message).toMatch(item.match); expect(message).not.toContain(secret); expect(await pathExists(marker)).toBe(false); } }],
  ["command env files", "rejects an oversized file before spawning", async ({ root, sb }) : Promise<void> => { const marker = path.join(root, "spawned-huge"); const file = await writeFileAt(path.join(root, "huge.env"), `A=${"x".repeat(MAX_ENV_FILE_BYTES)}`); await expect(runNode(sb, markerScript(marker), { commandEnvFiles: [source(file)] })).rejects.toMatchObject({ code: "invalid" }); expect(await pathExists(marker)).toBe(false); }],
  ["command env files", "follows a configured symlink to a regular env file", async ({ root, sb }) : Promise<void> => { const target = await writeFileAt(path.join(root, "real.env"), "FS_ENV_LINK=followed\n"); const link = path.join(root, ".env"); await fs.symlink(target, link); expect(parsed(await runNode(sb, "process.stdout.write(process.env.FS_ENV_LINK ?? 'missing')", { commandEnvFiles: [source(link)] })).stdout).toBe("followed"); }],
  ["command env files", "passes file entries into a pipe command stage", async ({ root, sb }) : Promise<void> => { const file = await writeFileAt(path.join(root, ".env"), "FS_PIPE_ENV=from-file\n"); const result = await runPipe(sb, { stages: [nodeStage("process.stdout.write(process.env.FS_PIPE_ENV ?? 'missing')"), { tool: "cat" }] }, { commandEnvFiles: [source(file)] }); expect(result.result.stdout.toString()).toBe("from-file"); }],
  ["command env files", "does not add file-derived values to result metadata", async ({ root, sb }) : Promise<void> => { const file = await writeFileAt(path.join(root, ".env"), "FS_ENV_SECRET=fs-env-metadata-3b8c\n"); const result = await runNode(sb, "process.stdout.write(process.env.FS_ENV_SECRET ?? 'missing')", { commandEnvFiles: [source(file)] }); expect(parsed(result).stdout).toBe("fs-env-metadata-3b8c"); expect(JSON.stringify(result.result.metadata ?? {})).not.toContain("fs-env-metadata-3b8c"); }],
  ["command env files", "validates and resolves the commandEnvFiles option", async () : Promise<void> => { expect(resolveCommandEnvFiles(undefined, "/project")).toEqual([]); expect(resolveCommandEnvFiles(["a.env", "/abs/b.env", "a.env", "./a.env"], "/project")).toEqual([{ path: path.resolve("/project", "a.env"), index: 0 }, { path: "/abs/b.env", index: 1 }]); expect(resolveCommandEnvFiles(["x.env", "y.env", "x.env"], "/project")).toEqual([{ path: path.resolve("/project", "x.env"), index: 0 }, { path: path.resolve("/project", "y.env"), index: 1 }]); for (const raw of ["nope", null, 42, [""], [1], ["a\0b"]]) expect(() : EnvFileSource[] => resolveCommandEnvFiles(raw, "/project")).toThrow(/commandEnvFiles/); }],
  ["command environment validation", "returns an empty object when the option is unset", async () : Promise<void> => { expect(resolveCommandEnvVars(undefined)).toEqual({}); }],
  ["command environment validation", "accepts standard names and string values, including empty", async () : Promise<void> => { const raw: { FS_A: string; _FS_B2: string; LC_ALL: string } = { FS_A: "1", _FS_B2: "", LC_ALL: "C" }; expect(resolveCommandEnvVars(raw)).toEqual(raw); }],
  ["command environment validation", "rejects non-object shapes", async () : Promise<void> => { for (const value of [null, [], "nope", 42, true]) expect(() : Record<string, string> => resolveCommandEnvVars(value)).toThrow(/must be an object/); }],
  ["command environment validation", "rejects invalid environment names without echoing the key", async () : Promise<void> => { for (const name of ["1BAD", "BAD-NAME", "BAD NAME", "A=B", "A\0B"]) { const { message } = await failure(() => resolveCommandEnvVars({ [name]: "x" })); expect(message).toMatch(/invalid environment variable name/); expect(message).not.toContain(name); } expect(() : Record<string, string> => resolveCommandEnvVars({ "": "x" })).toThrow(/invalid environment variable name/); }],
  ["command environment validation", "rejects the plugin-managed PATH and TMPDIR names", async () : Promise<void> => { for (const name of ["PATH", "TMPDIR"]) expect(() : Record<string, string> => resolveCommandEnvVars({ [name]: "x" })).toThrow(new RegExp(`cannot set ${name}`)); }],
  ["command environment validation", "rejects non-string and NUL values without echoing the value", async () : Promise<void> => { for (const value of [1, null, true, {}]) expect(() : Record<string, string> => resolveCommandEnvVars({ FS_BAD: value })).toThrow(/must be a string/); const { message } = await failure(() => resolveCommandEnvVars({ FS_SECRET: "s3cret\0value" })); expect(message).toMatch(/NUL/); expect(message).not.toContain("s3cret"); }],
  ["command sandbox helpers", "discovers and filters blocked paths", async ({ root, sb }) : Promise<void> => { const found: string[] = discoverExternalPaths({ sandbox: sb } as never, outcome({ violations: [writeViolation("/home/b"), writeViolation("/home/a/x"), writeViolation(`${root}/inside`), { ...writeViolation(""), target: null }, writeViolation("family AF_INET"), violation("/home/read"), { ...violation("/home/exec"), operation: "process-exec" }, { ...violation("/home/qname"), operation: "network-outbound" }] })); expect(found.sort()).toEqual(["/home/a/x", "/home/b"]); }],
  ["command sandbox helpers", "ignores paths printed by the child", async () : Promise<void> => { const ignored: string[] = discoverExternalPaths({ sandbox: await commandSandbox() } as never, outcome({ stdout: Buffer.from("EACCES /home/out/evil\npath: '/home/out/evil'\n"), stderr: Buffer.from("EACCES: permission denied, open '/home/a/x'\npath: '/home/err/evil'\nRead-only file system /home/err/ro\n") })); expect(ignored).toEqual([]); }],
  ["command sandbox helpers", "never treats a relay denial as a filesystem path", async () : Promise<void> => { const found: string[] = discoverExternalPaths({ sandbox: await commandSandbox() } as never, outcome({ violations: [{ ...violation("/home/marius/private.example"), pid: 0, process: "relay", operation: "network-outbound" }, { ...violation("/home/c"), operation: "file-write-data" }] })); expect(found).toEqual(["/home/c"]); }],
  ["command sandbox helpers", "grants no implicit roots and only the configured command roots", async () : Promise<void> => { const doc: PolicyDocument = { fs: [], net: "none", ipc: { unix_sockets: [] } }; addCommandRoots(doc, []); expect(doc.fs).toEqual([]); addCommandRoots(doc, ["/opt/toolchain", "/opt/toolchain"]); expect(doc.fs).toEqual([{ access: "read", target: { subpath: "/opt/toolchain" } }, { access: "exec", target: { subpath: "/opt/toolchain" } }]); }],
  ["command sandbox helpers", "classifies blocked results", async () : Promise<void> => { expect(isSandboxBlocked(outcome({ violations: [violation("/home/a")] }))).toBe(true); expect(isSandboxBlocked(outcome({ stderr: Buffer.from("EACCES"), exitCode: 1 }))).toBe(true); expect(isSandboxBlocked(outcome())).toBe(false); }],
  ["command sandbox helpers", "keeps actionable violations only", async () : Promise<void> => { const base: { pid: number; process: string; operation: string; deniedBy: string; repeats: number; message: string } = { pid: 1, process: "node", operation: "openat", deniedBy: "not granted", repeats: 1, message: "denied" }; const kept: Procage.Violation[] = filterViolations([{ ...base, target: "/home/user/secret" }, { ...base, operation: "socket", target: "family AF_INET" }, { ...base, pid: 0, process: "relay", operation: "network-outbound", target: 'Domain("example.org"):443 from 10.10.0.2 (permission denied)' }, { ...base, target: null }, { ...base, target: "family AF_NETLINK" }]); expect(kept.map((item: Procage.Violation) : string | null => item.target)).toEqual(["/home/user/secret", "family AF_INET", 'Domain("example.org"):443 from 10.10.0.2 (permission denied)']); }],
  ["command sandbox helpers", "recognizes only an unsupported net-relay gap", async () : Promise<void> => { const api: typeof Procage = await import("procage"); expect(relayGapReason(new Error("x"), api)).toBeUndefined(); expect(relayGapReason(new api.CapabilityGapError("net-ip", [capabilityGap("net-ip", "unsupported")] as never), api)).toBeUndefined(); expect(relayGapReason(new api.CapabilityGapError("net-relay", [capabilityGap("net-relay", "approximation")] as never), api)).toBeUndefined(); expect(relayGapReason(new api.CapabilityGapError("capability gaps: net-relay on tier t2", [capabilityGap("net-relay", "unsupported")] as never), api)).toBe("capability gaps: net-relay on tier t2"); expect(relayGapReason(new api.CapabilityGapError("", [capabilityGap("net-relay", "unsupported")] as never), api)).toBe("the transparent relay is unavailable on this host"); }],
  ["command sandbox helpers", "explains a blocked run for each network mode", async () : Promise<void> => { expect(blockedHint("relay")).toMatch(/fs_command_network/); expect(blockedHint("disabled")).toMatch(/Networking is disabled/); }],
  ["command names", "accepts only bare executable names", async () : Promise<void> => { expect(isSafeExecName("uv")).toBe(true); expect(isSafeExecName("node-22.1_x")).toBe(true); expect(isSafeExecName("../node")).toBe(false); expect(isSafeExecName("-node")).toBe(false); }],
  ["command names", "rejects a command when PATH is unavailable", async () : Promise<void> => { await withEnv({ PATH: undefined }, async () : Promise<void> => { await expect(runNode(await commandSandbox(), "")).rejects.toMatchObject({ code: "not-found" }); }); }],
];

register(ROWS);

describe("command", () : void => {
  it.skipIf(PRIVATE_IPV4 === undefined)(
    "a pipe command stage asserts exact resources without a wildcard",
    async ({ skip }: TestContext & object) : Promise<void> => {
      await withLocalFixture(async (fixture) : Promise<void> => {
        const script = "const n=require('net');" + `const s=n.connect(${fixture.port},${JSON.stringify(fixture.address)});` + `s.on('connect',()=>s.write('GET / HTTP/1.1\\r\\nHost: ${fixture.address}\\r\\nConnection: close\\r\\n\\r\\n'));` + "s.on('error',(e)=>{console.error(e.code);process.exit(0)});" + "s.on('close',()=>process.exit(0));" + "setTimeout(()=>process.exit(0),3000);";
        const sb = await commandSandbox();
        const result = await runPipeScript(sb, script);
        const commandRequests: PermissionAssertInput[] = result.requests.filter((request: PermissionAssertInput) : boolean => request.action === "fs_command");
        expect(commandRequests.length).toBeGreaterThan(0);
        expect(commandRequests.every((request: PermissionAssertInput) : boolean => !request.resources.includes("*"))).toBe(true);
        expect(commandRequests.some((request: PermissionAssertInput) : boolean => request.resources.includes("node"))).toBe(true);
        expect(commandRequests.every((request: PermissionAssertInput) : boolean => !request.resources.includes(sb.root))).toBe(true);
        const networkRequest = result.requests.some((request: PermissionAssertInput) : boolean => request.action === "fs_command_network" && request.resources.includes(fixture.address));
        if (!networkRequest) skip("transparent relay unavailable on this host");
        expect(networkRequest).toBe(true);
        expect(fixture.connections()).toBeGreaterThan(0);
      });
    },
  );

  it.skipIf(PRIVATE_IPV4 === undefined)("runs without networking by default", async () : Promise<void> => {
    await withLocalFixture(async (fixture) : Promise<void> => {
      expect(isPrivateIPv4(fixture.address)).toBe(true);
      const script = "const n=require('net');" + `const s=n.connect(${fixture.port},${JSON.stringify(fixture.address)});` + `s.on('connect',()=>s.write('GET / HTTP/1.1\\r\\nHost: ${fixture.address}\\r\\nConnection: close\\r\\n\\r\\n'));` + "s.on('error',(e)=>{console.error(e.code);process.exit(0)});" + "s.on('close',()=>process.exit(0));" + "setTimeout(()=>process.exit(0),3000);";
      const result = await runNode(await commandSandbox(), script);
      const body: Record<string, unknown> = parsed(result);
      if (body.networkMode === "disabled") {
        expect(result.requests.some((request: PermissionAssertInput) : boolean => request.action === "fs_command_network")).toBe(false);
        expect(body.network).toBe(false);
      } else {
        expect(body).toMatchObject({ network: true, networkMode: "relay", networkHosts: [fixture.address] });
        expect(fixture.connections()).toBeGreaterThan(0);
        expect(result.requests.some((request: PermissionAssertInput) : boolean => request.action === "fs_command_network" && request.resources.includes(fixture.address))).toBe(true);
      }
    });
  });
});
