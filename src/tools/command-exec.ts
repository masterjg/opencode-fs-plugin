import type * as Procage from "procage";
import type { CageOptions, Gap, Relaxation, Violation } from "procage";
import * as fs from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import { randomBytes } from "node:crypto";
import * as path from "node:path";
import type { BigIntStats, Stats } from "node:fs";
import { FsError, errorMessage } from "../core/errors.js";
import { resolveCommandEnvVars } from "../core/env.js";
import { loadEnvFiles } from "../core/env-file.js";
import { RelayControlServer } from "../core/relay-control.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import { collect } from "../core/stream.js";
import { textResult } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";

/** Proxy settings the child may inherit in addition to the preset's own
 * environment allowlist. They are passed explicitly because the policy's
 * allowlist does not name them. The validated `commandEnvVars`, `commandEnvFiles`,
 * and per-call `envVars` entries are also passed explicitly; no other caller
 * `process.env` variable is, but the preset's allowlist still applies, and a
 * proxy variable may itself carry proxy credentials. */
const EXEC_PROXY_ENV: readonly [
  "HTTP_PROXY",
  "HTTPS_PROXY",
  "ALL_PROXY",
  "NO_PROXY",
  "http_proxy",
  "https_proxy",
  "all_proxy",
  "no_proxy",
  "npm_config_proxy",
  "npm_config_https_proxy",
  "npm_config_http_proxy",
  "npm_config_noproxy",
  "NPM_CONFIG_PROXY",
  "NPM_CONFIG_HTTPS_PROXY",
  "NPM_CONFIG_HTTP_PROXY",
  "NPM_CONFIG_NOPROXY",
] = [
  "HTTP_PROXY",
  "HTTPS_PROXY",
  "ALL_PROXY",
  "NO_PROXY",
  "http_proxy",
  "https_proxy",
  "all_proxy",
  "no_proxy",
  "npm_config_proxy",
  "npm_config_https_proxy",
  "npm_config_http_proxy",
  "npm_config_noproxy",
  "NPM_CONFIG_PROXY",
  "NPM_CONFIG_HTTPS_PROXY",
  "NPM_CONFIG_HTTP_PROXY",
  "NPM_CONFIG_NOPROXY",
] as const;

const EXEC_NAME: RegExp = /^[A-Za-z0-9][A-Za-z0-9._+-]*$/;

/** Rejects executable names that contain shell syntax.
 *
 * @param {string} value
 * @returns {boolean} */
export function isSafeExecName(value: string): boolean {
  return EXEC_NAME.test(value);
}

export interface PolicyDocument {
  fs: { access: string; target: { subpath: string } }[];
  net: string;
  ipc: { unix_sockets: string[] };
  [key: string]: unknown;
}

/** How a run reaches the network: procage's transparent relay on Linux T1, or
 * no networking at all. There is no proxy or all-IP fallback. */
export type NetworkMode = "relay" | "disabled";

/** A relay control endpoint handed to procage's cage options. */
interface RelaySettings {
  readonly socketPath: string;
  /** Unsigned 64-bit run id, as a decimal string on the wire. */
  readonly runId: bigint;
}

/** The `net-relay` gap an unsupported backend reports, if this error is one.
 *
 * @param {unknown} error
 * @param {typeof Procage} api
 * @returns {string | undefined}
 */
export function relayGapReason(error: unknown, api: typeof Procage): string | undefined {
  if (!(error instanceof api.CapabilityGapError)) return undefined;
  const unsupported: boolean = error.gaps.some((gap: Gap) : boolean => gap.construct === "net-relay" && gap.kind === "unsupported");
  if (!unsupported) return undefined;
  const message: string = error.message.trim();
  return message.length > 0 ? message : "the transparent relay is unavailable on this host";
}

/** A recognized unsupported relay backend; the run retries with networking off. */
class RelayUnsupportedError extends Error {
  /** Constructor.
   *
   * @param {string} reason */
  constructor(reason: string) {
    super(reason);
    this.name = "RelayUnsupportedError";
  }
}

/** Why a blocked run failed, and what to do about it.
 *
 * @param {NetworkMode} mode
 * @returns {string}
 */
export function blockedHint(mode: NetworkMode): string {
  return mode === "relay"
    ? "The sandbox denied a path or refused a network flow. Approve the denied path, or the refused resource in fs_command_network, and retry."
    : "Networking is disabled in this sandbox. Approve the denied external path in the permission prompt and retry; relayed networking needs Linux tier T1.";
}

export interface ExecOutcome {
  stdout: Buffer;
  stderr: Buffer;
  exitCode: number;
  signal: string | null;
  timedOut: boolean;
  aborted: boolean;
  /** The mode the sandbox actually ran. */
  networkMode: NetworkMode;
  violations: Violation[];
}

interface CommandMetadata {
  /** Allow metadata to satisfy the generic JSON record contract. */
  [key: string]: unknown;
  externalPaths: string[];
  networkReason?: string;
  command: string;
  args: string[];
  exitCode: number;
  signal: string | null;
  timedOut: boolean;
  aborted: boolean;
  sandboxBlocked: boolean;
  violations: number;
  network: boolean;
  networkMode: NetworkMode;
  networkHosts: string[];
}

interface CommandPipeResult {
  stdout: Buffer;
  stderr: string;
  exitCode: 0 | 1;
  metadata: CommandMetadata;
}

type CommandResult = ToolResult | CommandPipeResult;

/** The per-call input of one `fs.command` invocation, already schema-checked. */
interface CommandInput {
  command: string;
  args?: string[];
  cwd?: string;
  stdin?: string;
  timeoutMs?: number;
  envVars?: Record<string, unknown>;
}

/** Network approvals accumulated for one run. */
interface NetworkApprovals {
  /** Approved `fs_command_network` resources, in approval order. */
  readonly resources: string[];
  /** Approved external write boundaries, in approval order. */
  readonly approved: { full: string }[];
  /** Assert one network resource and remember it. */
  assert: (resource: string) => Promise<void>;
}

/** Validated inputs and per-call state that the first spawn attempt needs. */
interface PreparedCommand {
  readonly command: string;
  readonly executable: { path: string; real: string };
  readonly args: string[];
  readonly cwd: string;
  readonly tempDir: string;
  readonly commandPaths: readonly string[];
  readonly fileEnvVars: Record<string, string>;
  readonly envVars: Record<string, string>;
  readonly network: NetworkApprovals;
}

interface CagedInput {
  command: string;
  executable: { path: string; real: string };
  args: string[];
  cwd: string;
  timeoutMs: number;
  allowed: { full: string }[];
  tempDir: string;
  input: Buffer | undefined;
  commandPaths: readonly string[];
  /** Validated entries parsed from the configured env files, in merge order. */
  fileEnvVars: Readonly<Record<string, string>>;
  /** Validated per-call overlay, layered over the plugin defaults when the child env is built. */
  envVars: Readonly<Record<string, string>>;
  relay?: RelaySettings;
}

interface RelayAttempt {
  outcome: ExecOutcome;
  mode: NetworkMode;
  reason?: string;
}

let procage: Promise<typeof Procage> | undefined;

/** The procage cage instance type, derived from the one constructor in use. */
type CageInstance = Procage.Cage;

/** Run one validated `fs.command` invocation end to end.
 * @primary
 *
 * @param {RunContext} ctx
 * @param {CommandInput} input
 * @param {IO} io
 * @returns {Promise<CommandResult>} */
export async function executeCommand(
  ctx: RunContext,
  input: CommandInput,
  io: IO,
): Promise<CommandResult> {
  const prepared: PreparedCommand = await prepareCommand(ctx, input);
  try {
    const inputData: Buffer | undefined = io.stdin === undefined
      ? input.stdin === undefined ? undefined : Buffer.from(input.stdin)
      : await collect(io.stdin);
    const base: Omit<CagedInput, "relay"> = {
      command: prepared.command,
      executable: prepared.executable,
      args: prepared.args,
      cwd: prepared.cwd,
      timeoutMs: input.timeoutMs ?? 120_000,
      allowed: prepared.network.approved,
      tempDir: prepared.tempDir,
      input: inputData,
      commandPaths: prepared.commandPaths,
      fileEnvVars: prepared.fileEnvVars,
      envVars: prepared.envVars,
    };
    const attempt: RelayAttempt = await runAttempts(
      ctx,
      base,
      prepared.network,
    );
    return commandResult(
      io,
      attempt,
      prepared.network,
      prepared.command,
      prepared.args,
    );
  } finally {
    try {
      await fs.rm(prepared.tempDir, { recursive: true, force: true });
    } catch {
      /* already gone */
    }
  }
}

/** Load procage once per process. A failure is reported as an unsupported
 * sandbox rather than a raw import error.
 *
 * @returns {Promise<typeof Procage>} */
async function loadProcageApi(): Promise<typeof Procage> {
  try {
    procage ??= import("procage");
    return await procage;
  } catch (error: unknown) {
    throw new FsError(`exec sandbox is unavailable: ${String(error)}`, "unsupported");
  }
}

// Validate one invocation and resolve everything the first spawn attempt
// needs. The order is fixed: the arguments are checked before any permission
// or filesystem work, the `fs_command` decision comes before the configured
// `.env` files are read, and the temp directory is created last so a failure
// before it needs no cleanup.
/** @param {RunContext} ctx
 * @param {CommandInput} input
 * @returns {Promise<PreparedCommand>} */
async function prepareCommand(ctx: RunContext, input: CommandInput): Promise<PreparedCommand> {
  const command: string = input.command.trim();
  if (!isSafeExecName(command)) {
    throw new FsError(`command must be a bare executable name: "${input.command}"`, "invalid");
  }
  const args: string[] = input.args ?? [];
  if (args.some((arg: string) : boolean => arg.includes("\0"))) {
    throw new FsError("arguments must not contain NUL bytes.", "invalid");
  }
  // Validated before any permission or filesystem work for this command: a
  // malformed overlay fails closed, and this command is never spawned. A
  // pipe stage can be reached after earlier stages already ran.
  const envVars: Record<string, string> = resolveCommandEnvVars(input.envVars, "envVars");
  await ctx.permission.assertTrusted([command]);

  const requested: string = input.cwd ?? ".";
  // Follow a final symlink: the child is started in the canonical directory,
  // so a project link to an outside directory must assert that real boundary
  // and the policy write rule must name the same canonical path.
  const cwdTarget: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
  const cwdStats: Stats | BigIntStats = await ctx.sandbox.stat(cwdTarget.full, requested);
  if (!cwdStats.isDirectory()) throw new FsError(`cwd is not a directory: "${requested}"`, "not-directory");
  await ctx.permission.assertExternal([{ target: cwdTarget, boundary: cwdTarget.full }]);
  if (isAborted(ctx.signal)) throw new FsError("command interrupted.", "interrupted");

  // Configured .env files are read once per call, so rotation applies
  // without a plugin reload; a relay fallback retry reuses this snapshot
  // rather than reading again. The fs_command decision above comes first: a
  // denied command never causes a read. A missing, unreadable, non-regular,
  // oversized, or malformed file fails here, before executable resolution,
  // temp-directory creation, and any child spawn.
  const fileEnvVars: Record<string, string> = await loadEnvFiles(
    ctx.commandEnvFiles,
    ctx.concurrency,
    ctx.signal,
  );

  const executable: { path: string; real: string } = await resolveExecutable(command, ctx.commandPaths);
  const tempDir: string = await fs.mkdtemp(path.join(ctx.tmpdir, "fs-exec-"));
  const resources: string[] = [];
  const approved: { full: string }[] = [];
  return {
    command,
    executable,
    args,
    cwd: cwdTarget.full,
    tempDir,
    commandPaths: ctx.commandPaths,
    fileEnvVars,
    envVars,
    network: {
      resources,
      approved,
      assert: async (resource: string): Promise<void> => {
        await ctx.permissionFor("fs_command_network").assertTrusted([resource]);
        if (!resources.includes(resource)) resources.push(resource);
      },
    },
  };
}

// One approval round per retry: run an attempt, then approve the external
// write boundaries its structured denials named. A round that approves nothing
// ends the loop.
/** @param {RunContext} ctx
 * @param {Omit<CagedInput, "relay">} base
 * @param {NetworkApprovals} network
 * @returns {Promise<RelayAttempt>} */
async function runAttempts(
  ctx: RunContext,
  base: Omit<CagedInput, "relay">,
  network: NetworkApprovals,
): Promise<RelayAttempt> {
  let attempt: RelayAttempt = await runAttempt(
    ctx,
    base,
    network.assert,
  );
  // The first attempt always runs; each later one follows an approval round.
  for (let round: number = 1; round <= 12; round++) {
    const deniedPaths: string[] = discoverExternalPaths(ctx, attempt.outcome)
      .filter((candidate: string) : boolean => !network.approved.some((entry: { full: string }) : boolean => entry.full === candidate));
    const added: boolean = await approveDeniedPaths(
      ctx,
      network.approved,
      deniedPaths,
    );
    if (!added || round === 12) break;
    attempt = await runAttempt(
      ctx,
      base,
      network.assert,
    );
  }
  return attempt;
}

/** @param {RunContext} ctx
 * @param {{ full: string }[]} approved
 * @param {string[]} deniedPaths
 * @returns {Promise<boolean>} */
async function approveDeniedPaths(
  ctx: RunContext,
  approved: { full: string }[],
  deniedPaths: string[],
): Promise<boolean> {
  let added: boolean = false;
  for (const candidate of deniedPaths) {
    const target: ResolvedTarget | undefined = await existingBoundary(ctx, candidate);
    if (target === undefined) continue;
    const stats: Stats | BigIntStats | undefined = await ctx.sandbox.stat(target.full, candidate).catch(() : undefined => undefined);
    if (stats === undefined) continue;
    const boundary: string = stats.isDirectory() ? target.full : path.dirname(target.full);
    const dirTarget: ResolvedTarget = await ctx.sandbox.resolveExisting(boundary, { allowRoot: true });
    if (approved.some((entry: { full: string }) : boolean => entry.full === dirTarget.full)) continue;
    await ctx.permission.assertExternal([{ target: dirTarget, boundary: dirTarget.full }]);
    approved.push({ full: dirTarget.full });
    added = true;
  }
  return added;
}

// Render the finished attempt: the pipe stage gets the raw bytes, a direct
// call gets the JSON body and the exit status the caller asked for.
/** @param {IO} io
 * @param {RelayAttempt} attempt
 * @param {NetworkApprovals} network
 * @param {string} command
 * @param {string[]} args
 * @returns {CommandResult} */
function commandResult(
  io: IO,
  attempt: RelayAttempt,
  network: NetworkApprovals,
  command: string,
  args: string[],
): CommandResult {
  const outcome: ExecOutcome = attempt.outcome;
  const sandboxBlocked: boolean = isSandboxBlocked(outcome);
  const metadata: CommandMetadata = {
    command,
    args,
    exitCode: outcome.exitCode,
    signal: outcome.signal,
    timedOut: outcome.timedOut,
    aborted: outcome.aborted,
    sandboxBlocked,
    violations: outcome.violations.length,
    network: attempt.mode === "relay",
    networkMode: attempt.mode,
    networkHosts: network.resources,
    ...(attempt.reason === undefined ? {} : { networkReason: attempt.reason }),
    externalPaths: network.approved.map((entry: { full: string }) : string => entry.full),
  };
  if (io.piped === true) {
    return {
      stdout: outcome.stdout,
      stderr: outcome.stderr.toString("utf8"),
      exitCode: outcome.exitCode === 0 ? 0 : 1,
      metadata,
    };
  }
  const body: {
    hint?: string;
    stdout: string;
    stderr: string;
    violations: Procage.Violation[];
    externalPaths: string[];
    networkReason?: string;
    command: string;
    args: string[];
    exitCode: number;
    signal: string | null;
    timedOut: boolean;
    aborted: boolean;
    sandboxBlocked: boolean;
    network: boolean;
    networkMode: NetworkMode;
    networkHosts: string[];
  } = {
    ...metadata,
    stdout: outcome.stdout.toString("utf8"),
    stderr: outcome.stderr.toString("utf8"),
    violations: outcome.violations,
    ...(sandboxBlocked ? { hint: blockedHint(attempt.mode) } : {}),
  };
  return textResult(
    JSON.stringify(
      body,
      null,
      2,
    ),
    metadata,
    outcome.exitCode === 0 ? 0 : 1,
  );
}

/** Reports whether a signal is aborted without letting earlier flow analysis
 * narrow the property across an await.
 *
 * @param {AbortSignal} signal
 * @returns {boolean} */
function isAborted(signal: AbortSignal): boolean {
  return signal.aborted;
}

// One spawn attempt. The relay control server starts before the cage is built
// and stays open until the run ends; a recognized unsupported relay backend
// closes it and retries the same attempt with networking off. A control server
// that cannot start is treated the same way: without it every flow is refused,
// so the run keeps networking off instead of failing outright.
/** @param {RunContext} ctx
 * @param {Omit<CagedInput, "relay">} base
 * @param {(resource: string) => Promise<void>} assertNetwork
 * @returns {Promise<RelayAttempt>} */
async function runAttempt(
  ctx: RunContext,
  base: Omit<CagedInput, "relay">,
  assertNetwork: (resource: string) => Promise<void>,
): Promise<RelayAttempt> {
  if (isAborted(ctx.signal)) throw new FsError("exec interrupted.", "interrupted");
  const runId: bigint = randomBytes(8).readBigUInt64BE(0);
  const control: RelayControlServer = new RelayControlServer({ runId, assertNetwork });
  let socketPath: string;
  try {
    socketPath = await control.start();
  } catch (error: unknown) {
    // An abort during relay setup must not fall through to an offline child.
    if (isAborted(ctx.signal)) throw new FsError("exec interrupted.", "interrupted");
    // Nothing is granted without the relay, so this fallback cannot mask a
    // denial; it only reports why networking is disabled.
    return {
      outcome: await runCaged(ctx, base),
      mode: "disabled",
      reason: errorMessage(error),
    };
  }
  try {
    if (isAborted(ctx.signal)) throw new FsError("exec interrupted.", "interrupted");
    try {
      return { outcome: await runCaged(ctx, { ...base, relay: { runId, socketPath } }), mode: "relay" };
    } catch (error: unknown) {
      if (!(error instanceof RelayUnsupportedError)) throw error;
      return {
        outcome: await runCaged(ctx, base),
        mode: "disabled",
        reason: error.message,
      };
    }
  } finally {
    await control.close();
  }
}

/** @param {RunContext} ctx
 * @param {CagedInput} input
 * @returns {Promise<ExecOutcome>} */
async function runCaged(ctx: RunContext, input: CagedInput): Promise<ExecOutcome> {
  const cage: CageInstance = await createCage(ctx, input);
  const env: Record<string, string> = buildChildEnv(ctx, input);
  return await spawnAndCollect(
    ctx,
    cage,
    input,
    env,
  );
}

// Load procage, build the policy document and cage options, and construct the
// cage. A recognized unsupported relay backend becomes
// `RelayUnsupportedError`, so the attempt can retry with networking off.
/** @param {RunContext} ctx
 * @param {CagedInput} input
 * @returns {Promise<CageInstance>} */
async function createCage(ctx: RunContext, input: CagedInput): Promise<CageInstance> {
  const api: typeof Procage = await loadProcageApi();

  const doc: PolicyDocument = api.Policy.preset(
    "agent_workspace",
    3,
    { workspace: ctx.sandbox.root },
  ).toJSON() as PolicyDocument;
  // Networking is off unless procage's relay replaces this policy value with
  // `Network::Relay`; the plugin never grants IP networking or resolver sockets.
  doc.net = "none";
  addRule(
    doc,
    "exec",
    path.dirname(input.executable.path),
  );
  addRule(
    doc,
    "exec",
    path.dirname(input.executable.real),
  );
  addRule(
    doc,
    "exec",
    path.dirname(process.execPath),
  );
  addRule(
    doc,
    "exec",
    path.resolve(path.dirname(process.execPath), ".."),
  );
  addRule(
    doc,
    "exec",
    path.dirname(input.executable.real),
  );
  addRule(
    doc,
    "exec",
    path.resolve(path.dirname(input.executable.real), ".."),
  );
  // Configured command roots are trusted for read and exec only. Never add a
  // write rule here: the option exists to resolve binaries, not to widen the
  // writable workspace. No root is granted implicitly.
  addCommandRoots(doc, input.commandPaths);
  addRule(
    doc,
    "write",
    input.tempDir,
  );
  addRule(
    doc,
    "write",
    input.cwd,
  );
  for (const allowed of input.allowed) addRule(
    doc,
    "write",
    allowed.full,
  );

  const cageOptions: CageOptions = {
    violations: true,
    acceptSpawnSnapshot: true,
    relax: [
      "waive:trust-handoff",
      "signals-same-user",
      "no-unix-sockets",
    ] as Relaxation[],
    ...(input.relay === undefined
      ? {}
      : {
        relay_control_socket: input.relay.socketPath,
        relay_run_id: input.relay.runId.toString(),
      }),
  };

  try {
    return new api.Cage(api.Policy.fromJSON(doc), cageOptions);
  } catch (error: unknown) {
    const reason: string | undefined = input.relay === undefined ? undefined : relayGapReason(error, api);
    if (reason !== undefined) throw new RelayUnsupportedError(reason);
    throw new FsError(`exec policy rejected: ${errorMessage(error)}`, "unsupported");
  }
}

// Build the child environment. The policy's allowlist supplies HOME, LANG,
// LC_ALL, PATH, TERM, TMPDIR and USER. Explicit values win over that allowlist,
// so pass only the tool's own TMPDIR, proxy settings, and the validated
// environment entries: forwarding process.env would defeat the preset's secret
// filtering. Configured entries, then file-derived entries in configured file
// order, then the per-call overlay are appended last so they override a
// same-named proxy value or preset allowlist entry; a later file overrides an
// earlier one, and the overlay wins over a same-named plugin or file value.
// PATH and TMPDIR cannot be set by any layer. The transparent relay treats a
// connection to the proxy as the proxy's own destination (never its CONNECT
// target), so the proxy's address, or its cached DNS name, is authorized
// through fs_command_network; the target URL behind the proxy is never treated
// as approved.
/** @param {RunContext} ctx
 * @param {CagedInput} input
 * @returns {Record<string, string>} */
function buildChildEnv(ctx: RunContext, input: CagedInput): Record<string, string> {
  const envEntries: [string, string][] = [["TMPDIR", input.tempDir]];
  for (const name of EXEC_PROXY_ENV) {
    const value: string | undefined = process.env[name];
    if (value !== undefined) envEntries.push([name, value]);
  }
  // Configured command roots are prepended to the existing PATH. Add nothing
  // when the option is empty, so the preset supplies its own PATH unchanged.
  if (input.commandPaths.length > 0) {
    envEntries.push([
      "PATH",
      [...input.commandPaths, process.env.PATH ?? ""]
        .filter((entry: string) : boolean => entry.length > 0)
        .join(path.delimiter),
    ]);
  }
  const mergedEnvVars: [string, string][] = Object.entries({
    ...ctx.commandEnvVars,
    ...input.fileEnvVars,
    ...input.envVars,
  });
  for (const [name, value] of mergedEnvVars) {
    envEntries.push([name, value]);
  }
  return Object.fromEntries(envEntries);
}

// Spawn the child and collect its output. The abort listener is attached
// before the spawn: an abort during the spawn await must still reach the child
// once it exists. The flag also captures an abort that already arrived during
// relay setup or cage construction, which a listener attached afterwards would
// never see.
/** @param {RunContext} ctx
 * @param {CageInstance} cage
 * @param {CagedInput} input
 * @param {Record<string, string>} env
 * @returns {Promise<ExecOutcome>} */
async function spawnAndCollect(
  ctx: RunContext,
  cage: CageInstance,
  input: CagedInput,
  env: Record<string, string>,
): Promise<ExecOutcome> {
  // The mode the sandbox actually runs; a relay was requested only when the
  // attempt passed one in.
  const networkMode: NetworkMode = input.relay === undefined ? "disabled" : "relay";
  let child: Awaited<ReturnType<typeof cage.spawn>> | undefined;
  let aborted: boolean = isAborted(ctx.signal);
  /** onAbort. */
  const onAbort: () => void = (): void => {
    aborted = true;
    child?.kill();
  };
  /** @returns {boolean} */
  const wasAborted: () => boolean = (): boolean => aborted;
  ctx.signal.addEventListener(
    "abort",
    onAbort,
    { once: true },
  );
  try {
    // An abort that arrived during relay setup or cage construction must not
    // start a child at all.
    if (aborted) throw new FsError("exec interrupted.", "interrupted");
    try {
      child = await cage.spawn([input.executable.path, ...input.args], {
        cwd: input.cwd,
        env,
        stdin: input.input !== undefined,
      });
    } catch (error: unknown) {
      if (wasAborted() || isAborted(ctx.signal)) throw new FsError("exec interrupted.", "interrupted");
      throw new FsError(`exec spawn failed: ${String(error)}`, "unsupported");
    }

    // The abort listener could not kill a child that did not exist yet.
    if (wasAborted()) child.kill();

    return await collectChildOutput(
      child,
      input,
      (): boolean => aborted,
      networkMode,
    );
  } finally {
    ctx.signal.removeEventListener("abort", onAbort);
  }
}

/** @param {Awaited<ReturnType<CageInstance["spawn"]>>} child
 * @param {CagedInput} input
 * @param {() => boolean} getAborted
 * @param {NetworkMode} networkMode
 * @returns {Promise<ExecOutcome>} */
async function collectChildOutput(
  child: Awaited<ReturnType<CageInstance["spawn"]>>,
  input: CagedInput,
  getAborted: () => boolean,
  networkMode: NetworkMode,
): Promise<ExecOutcome> {
  try {
    const out: Procage.Exit & { stdout: Buffer; stderr: Buffer; timedOut: boolean; } = await child.output({ timeout: input.timeoutMs, ...(input.input === undefined ? {} : { input: input.input }) });
    const violations: Procage.Violation[] = filterViolations(await child.violations());
    return {
      stdout: out.stdout,
      stderr: out.stderr,
      exitCode: out.timedOut ? 124 : getAborted() ? 130 : (out.exitCode ?? 1),
      signal: out.signal,
      timedOut: out.timedOut,
      aborted: getAborted(),
      networkMode,
      violations,
    };
  } catch (error: unknown) {
    if (getAborted()) {
      return {
        stdout: Buffer.alloc(0),
        stderr: Buffer.alloc(0),
        exitCode: 130,
        signal: null,
        timedOut: false,
        aborted: true,
        networkMode,
        violations: [],
      };
    }
    throw new FsError(`exec failed: ${String(error)}`, "unsupported");
  } finally {
    child.close();
  }
}

/** Resolve a denied path to the nearest existing ancestor, so a missing
 * directory or a redacted temp name still yields an approvable boundary.
 * The filesystem root is never exposed.
 *
 * @param {RunContext} ctx
 * @param {string} candidate
 * @returns {Promise<ResolvedTarget | undefined>} */
async function existingBoundary(
  ctx: RunContext,
  candidate: string,
): Promise<ResolvedTarget | undefined> {
  let current: string = candidate;
  for (;;) {
    const target: ResolvedTarget | undefined = await ctx.sandbox.resolveExisting(current, { allowRoot: true }).catch(() : undefined => undefined);
    if (target !== undefined) {
      return target.full === path.parse(target.full).root ? undefined : target;
    }
    current = path.dirname(current);
  }
}

/** @param {PolicyDocument} doc
 * @param {string} access
 * @param {string} target */
function addRule(doc: PolicyDocument, access: string, target: string): void {
  const subpath: string = path.resolve(target);
  if (doc.fs.some((rule: { access: string; target: { subpath: string; }; }) : boolean => rule.access === access && rule.target.subpath === subpath)) return;
  doc.fs.push({ access, target: { subpath } });
}

/** Grant read and exec on explicitly configured command roots. The list is the
 * only source of extra roots; an empty list grants nothing.
 *
 * @param {PolicyDocument} doc
 * @param {readonly string[]} roots
 * @returns {void} */
export function addCommandRoots(doc: PolicyDocument, roots: readonly string[]): void {
  for (const root of roots) {
    addRule(
      doc,
      "read",
      root,
    );
    addRule(
      doc,
      "exec",
      root,
    );
  }
}

/** Filters procage violations by requested path.
 *
 * @param {readonly Violation[]} violations
 * @returns {Violation[]} */
export function filterViolations(violations: readonly Violation[]): Violation[] {
  return violations.filter((violation: Violation) : boolean => {
    if (violation.operation === "network-outbound") return true;
    if (violation.target?.startsWith("/")) return true;
    return /AF_INET|AF_INET6/.test(violation.target ?? "");
  });
}

/** Reports whether an error is a sandbox denial.
 *
 * @param {ExecOutcome} outcome
 * @returns {boolean} */
export function isSandboxBlocked(outcome: ExecOutcome): boolean {
  if (outcome.violations.length > 0) return true;
  if (outcome.exitCode === 0) return false;
  return /EACCES|EPERM|EROFS|Permission denied|Read-only file system/i.test(outcome.stderr.toString("utf8"));
}

/** Finds external paths in a denial message.
 *
 * @param {RunContext} ctx
 * @param {ExecOutcome} outcome
 * @returns {string[]} */
export function discoverExternalPaths(ctx: RunContext, outcome: ExecOutcome): string[] {
  const found: Set<string> = new Set<string>();
  for (const violation of outcome.violations) {
    // Only a structured write denial may become a write grant. Seatbelt names
    // that family `file-write-*`; a read, exec, network, or unknown operation
    // must never widen the boundary, even when its target is an absolute path.
    if (!violation.operation.startsWith("file-write-")) continue;
    if (violation.target?.startsWith("/")) found.add(violation.target);
  }

  // Only structured violation targets are grant candidates. The child controls
  // stdout and stderr, so a path printed there (even next to an EACCES string)
  // must never widen the permission boundary.
  const root: string = ctx.sandbox.root;
  return [...found]
    .map((candidate: string) : string => path.resolve(candidate))
    .map((candidate: string) : string => candidate.replace(/\/\*+$/, ""))
    .filter((candidate: string) : boolean => candidate !== root && !candidate.startsWith(`${root}${path.sep}`))
    .filter((candidate: string, index: number, all: string[]) : boolean => all.indexOf(candidate) === index);
}

/** Resolves an executable through configured paths.
 *
 * @param {string} command
 * @param {readonly string[]} [commandPaths]
 * @returns {Promise<{ path: string; real: string }>} */
export async function resolveExecutable(
  command: string,
  commandPaths: readonly string[] = [],
): Promise<{ path: string; real: string }> {
  const directories: string[] = [
    ...commandPaths,
    ...(process.env.PATH ?? "").split(path.delimiter).filter(Boolean),
  ];
  for (const directory of directories) {
    const candidate: string = path.join(directory, command);
    try {
      await fs.access(candidate, fsConstants.X_OK);
      // A directory named like the command can pass the X_OK search check but
      // can never be spawned. Skip it so it does not shadow a real executable
      // further down PATH. `stat` follows symlinks, so a symlink to a regular
      // file still resolves and is accepted.
      const stats: Stats = await fs.stat(candidate);
      if (!stats.isFile()) continue;
      return { path: candidate, real: await fs.realpath(candidate) };
    } catch {
      // keep searching PATH
    }
  }
  throw new FsError(`exec command not found: "${command}"`, "not-found");
}
