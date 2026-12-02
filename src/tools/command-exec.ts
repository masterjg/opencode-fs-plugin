import type * as Procage from "procage";
import type { CageOptions, Gap, Relaxation, Violation } from "procage";
import { fs, getRuntime } from "../core/runtime.js";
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

/** Explicit child proxy allowlist; a proxy value may itself carry credentials. */
const EXEC_PROXY_ENV: readonly string[] = "HTTP_PROXY HTTPS_PROXY ALL_PROXY NO_PROXY http_proxy https_proxy all_proxy no_proxy npm_config_proxy npm_config_https_proxy npm_config_http_proxy npm_config_noproxy NPM_CONFIG_PROXY NPM_CONFIG_HTTPS_PROXY NPM_CONFIG_HTTP_PROXY NPM_CONFIG_NOPROXY".split(" ");

const EXEC_NAME: RegExp = /^[A-Za-z0-9][A-Za-z0-9._+-]*$/;

/** Rejects executable names that contain shell syntax.
 *
 * @param value -
 * @returns */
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
 * @param error -
 * @param api -
 * @returns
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
   * @param reason - */
  constructor(reason: string) {
    super(reason);
    this.name = "RelayUnsupportedError";
  }
}

/** Why a blocked run failed, and what to do about it.
 *
 * @param mode -
 * @returns
 */
export function blockedHint(mode: NetworkMode): string {
  return mode === "relay"
    ? "The sandbox denied a path or refused a network flow. Approve the denied path, or the refused resource in fs_command_network, and retry."
    : "Networking is disabled in this sandbox. Approve the denied external path in the permission prompt and retry; relayed networking needs Linux tier T1.";
}

/** Exit status shared by the runtime outcome and the reported metadata. */
interface OutcomeFields {
  exitCode: number;
  signal: string | null;
  timedOut: boolean;
  aborted: boolean;
}

export interface ExecOutcome extends OutcomeFields {
  stdout: Buffer;
  stderr: Buffer;
  /** The mode the sandbox actually ran. */
  networkMode: NetworkMode;
  violations: Violation[];
}

interface CommandMetadata extends OutcomeFields {
  /** Allow metadata to satisfy the generic JSON record contract. */
  [key: string]: unknown;
  externalPaths: string[];
  networkReason?: string;
  command: string;
  args: string[];
  sandboxBlocked: boolean;
  violations: number;
  network: boolean;
  networkMode: NetworkMode;
  networkHosts: string[];
}

interface CommandBody extends Omit<CommandMetadata, "violations"> {
  stdout: string;
  stderr: string;
  violations: Violation[];
  hint?: string;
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
 *
 * @param ctx -
 * @param input -
 * @param io -
 * @returns */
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
    const attempt: RelayAttempt = await runAttempts({
      ctx,
      base,
      network: prepared.network,
    });
    return commandResult({
      io,
      attempt,
      network: prepared.network,
      command: prepared.command,
      args: prepared.args,
    });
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
 * @returns */
async function loadProcageApi(): Promise<typeof Procage> {
  try {
    procage ??= import("procage");
    return await procage;
  } catch (error: unknown) {
    throw new FsError(`exec sandbox is unavailable: ${String(error)}`, "unsupported");
  }
}

// Validate in a fixed order: args, permission, env files, temp dir last.
/** @param ctx -
 * @param input -
 * @returns */
async function prepareCommand(ctx: RunContext, input: CommandInput): Promise<PreparedCommand> {
  const command: string = input.command.trim();
  if (!isSafeExecName(command)) {
    throw new FsError(`command must be a bare executable name: "${input.command}"`, "invalid");
  }
  const args: string[] = input.args ?? [];
  if (args.some((arg: string) : boolean => arg.includes("\0"))) {
    throw new FsError("arguments must not contain NUL bytes.", "invalid");
  }
  // A malformed overlay fails closed before any permission or spawn work.
  const envVars: Record<string, string> = resolveCommandEnvVars(input.envVars, "envVars");
  await ctx.permission.assertTrusted([command]);

  const requested: string = input.cwd ?? ".";
  // Follow a final symlink so the boundary and policy name the canonical path.
  const cwdTarget: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
  const cwdStats: Stats | BigIntStats = await ctx.sandbox.stat(cwdTarget.full, requested);
  if (!cwdStats.isDirectory()) throw new FsError(`cwd is not a directory: "${requested}"`, "not-directory");
  await ctx.permission.assertExternal([{ target: cwdTarget, boundary: cwdTarget.full }]);
  if (isAborted(ctx.signal)) throw new FsError("command interrupted.", "interrupted");

  // Read once per call so rotation applies; a denied command never reads one.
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

/** The run context and state shared by every retry round. */
interface AttemptPlan {
  readonly ctx: RunContext;
  readonly base: Omit<CagedInput, "relay">;
  readonly network: NetworkApprovals;
}

// Run an attempt, approve its denied write boundaries, stop when none is new.
/** @param plan -
 * @returns */
async function runAttempts(plan: AttemptPlan): Promise<RelayAttempt> {
  const { ctx, base, network }: AttemptPlan = plan;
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

/** @param ctx -
 * @param approved -
 * @param deniedPaths -
 * @returns */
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

/** The finished attempt and the command it ran. */
interface CommandReport {
  readonly io: IO;
  readonly attempt: RelayAttempt;
  readonly network: NetworkApprovals;
  readonly command: string;
  readonly args: string[];
}

/**
 * Renders a finished attempt for a pipe stage (raw bytes) or direct call (JSON).
 *
 * @param report -
 * @returns
 */
function commandResult(report: CommandReport): CommandResult {
  const { io, attempt, network, command, args }: CommandReport = report;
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
  const body: CommandBody = {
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
 * @param signal -
 * @returns */
function isAborted(signal: AbortSignal): boolean {
  return signal.aborted;
}

// Run one attempt with the relay; an unsupported or missing relay retries offline.
/** @param ctx -
 * @param base -
 * @param assertNetwork -
 * @returns */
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
      outcome: await runCaged({ ctx, input: base }),
      mode: "disabled",
      reason: errorMessage(error),
    };
  }
  try {
    if (isAborted(ctx.signal)) throw new FsError("exec interrupted.", "interrupted");
    try {
      return { outcome: await runCaged({ ctx, input: { ...base, relay: { runId, socketPath } } }), mode: "relay" };
    } catch (error: unknown) {
      if (!(error instanceof RelayUnsupportedError)) throw error;
      return {
        outcome: await runCaged({ ctx, input: base }),
        mode: "disabled",
        reason: error.message,
      };
    }
  } finally {
    await control.close();
  }
}

/** One constructed cage with its input and child environment. */
interface SpawnPlan {
  readonly cage: CageInstance;
  readonly input: CagedInput;
  readonly env: Record<string, string>;
}

/** One context and the caged input it runs. */
interface CagedPlan {
  readonly ctx: RunContext;
  readonly input: CagedInput;
}

/** @param plan -
 * @returns */
async function runCaged(plan: CagedPlan): Promise<ExecOutcome> {
  const { ctx, input }: CagedPlan = plan;
  const cage: CageInstance = await createCage(ctx, input);
  const env: Record<string, string> = buildChildEnv(ctx, input);
  return await spawnAndCollect(ctx, { cage, input, env });
}

// Build the policy and cage; a recognized relay gap retries with networking off.
/** @param ctx -
 * @param input -
 * @returns */
async function createCage(ctx: RunContext, input: CagedInput): Promise<CageInstance> {
  const api: typeof Procage = await loadProcageApi();

  const doc: PolicyDocument = api.Policy.preset(
    "agent_workspace",
    3,
    { workspace: ctx.sandbox.root },
  ).toJSON() as PolicyDocument;
  // Networking stays off unless procage's relay replaces this value.
  doc.net = "none";
  const execRoots: string[] = [
    path.dirname(input.executable.path),
    path.dirname(input.executable.real),
    path.dirname(process.execPath),
    path.resolve(path.dirname(process.execPath), ".."),
    path.resolve(path.dirname(input.executable.real), ".."),
  ];
  addRules(doc, "exec", execRoots);
  // Command roots are read+exec only; never widen the writable workspace.
  addCommandRoots(doc, input.commandPaths);
  const writeRoots: string[] = [input.tempDir, input.cwd, ...input.allowed.map((entry: { full: string }) : string => entry.full)];
  addRules(doc, "write", writeRoots);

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

// Build only the tool's TMPDIR, proxies, and validated entries: forwarding
// process.env would defeat the preset's secret filtering. Overlay wins last.
/** @param ctx -
 * @param input -
 * @returns */
function buildChildEnv(ctx: RunContext, input: CagedInput): Record<string, string> {
  const envEntries: [string, string][] = [["TMPDIR", input.tempDir]];
  for (const name of EXEC_PROXY_ENV) {
    const value: string | undefined = getRuntime().env[name];
    if (value !== undefined) envEntries.push([name, value]);
  }
  // Prepend configured roots; leave the preset PATH untouched when empty.
  if (input.commandPaths.length > 0) {
    envEntries.push([
      "PATH",
      [...input.commandPaths, getRuntime().env.PATH ?? ""]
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

// Attach the abort listener before spawning so an abort during the spawn
// await still reaches the child, and one from relay setup is never lost.
/** @param ctx -
 * @param plan -
 * @returns */
async function spawnAndCollect(ctx: RunContext, plan: SpawnPlan): Promise<ExecOutcome> {
  const { cage, input, env }: SpawnPlan = plan;
  const networkMode: NetworkMode = input.relay === undefined ? "disabled" : "relay";
  let child: Awaited<ReturnType<typeof cage.spawn>> | undefined;
  let aborted: boolean = isAborted(ctx.signal);
  /** onAbort. */
  const onAbort: () => void = (): void => {
    aborted = true;
    child?.kill();
  };
  /** @returns */
  const wasAborted: () => boolean = (): boolean => aborted;
  ctx.signal.addEventListener(
    "abort",
    onAbort,
    { once: true },
  );
  try {
    // Never start a child after an abort that arrived during setup.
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

    return await collectChildOutput({
      child,
      input,
      getAborted: (): boolean => aborted,
      networkMode,
    });
  } finally {
    ctx.signal.removeEventListener("abort", onAbort);
  }
}

/** A spawned child plus the state needed to collect its result. */
interface ChildOutputPlan {
  readonly child: Awaited<ReturnType<CageInstance["spawn"]>>;
  readonly input: CagedInput;
  readonly getAborted: () => boolean;
  readonly networkMode: NetworkMode;
}

/** @param plan -
 * @returns */
async function collectChildOutput(plan: ChildOutputPlan): Promise<ExecOutcome> {
  const { child, input, getAborted, networkMode }: ChildOutputPlan = plan;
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

/** Resolve a denied path to its nearest existing ancestor, never the root.
 *
 * @param ctx -
 * @param candidate -
 * @returns */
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

/** @param doc -
 * @param access -
 * @param target - */
function addRule(doc: PolicyDocument, access: string, target: string): void {
  const subpath: string = path.resolve(target);
  if (doc.fs.some((rule: { access: string; target: { subpath: string; }; }) : boolean => rule.access === access && rule.target.subpath === subpath)) return;
  doc.fs.push({ access, target: { subpath } });
}

/**
 * Adds one rule per target, in order, skipping duplicates.
 *
 * @param doc -
 * @param access -
 * @param targets -
 */
function addRules(doc: PolicyDocument, access: string, targets: readonly string[]): void {
  for (const target of targets) addRule(doc, access, target);
}

/** Grant read and exec on explicitly configured roots; empty grants nothing.
 *
 * @param doc -
 * @param roots -
 * @returns */
export function addCommandRoots(doc: PolicyDocument, roots: readonly string[]): void {
  const rules: { access: string; target: string }[] = roots.flatMap((root: string) : { access: string; target: string }[] => [
    { access: "read", target: root },
    { access: "exec", target: root },
  ]);
  for (const rule of rules) addRule(doc, rule.access, rule.target);
}

/** Filters procage violations by requested path.
 *
 * @param violations -
 * @returns */
export function filterViolations(violations: readonly Violation[]): Violation[] {
  return violations.filter((violation: Violation) : boolean => {
    if (violation.operation === "network-outbound") return true;
    if (violation.target?.startsWith("/")) return true;
    return /AF_INET|AF_INET6/.test(violation.target ?? "");
  });
}

/** Reports whether an error is a sandbox denial.
 *
 * @param outcome -
 * @returns */
export function isSandboxBlocked(outcome: ExecOutcome): boolean {
  if (outcome.violations.length > 0) return true;
  if (outcome.exitCode === 0) return false;
  return /EACCES|EPERM|EROFS|Permission denied|Read-only file system/i.test(outcome.stderr.toString("utf8"));
}

/** Finds external paths in a denial message.
 *
 * @param ctx -
 * @param outcome -
 * @returns */
export function discoverExternalPaths(ctx: RunContext, outcome: ExecOutcome): string[] {
  const found: Set<string> = new Set<string>();
  for (const violation of outcome.violations) {
    // Only a structured `file-write-*` denial may become a write grant.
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
 * @param command -
 * @param commandPaths -
 * @returns */
export async function resolveExecutable(
  command: string,
  commandPaths: readonly string[] = [],
): Promise<{ path: string; real: string }> {
  const directories: string[] = [
    ...commandPaths,
    ...(getRuntime().env.PATH ?? "").split(path.delimiter).filter(Boolean),
  ];
  for (const directory of directories) {
    const candidate: string = path.join(directory, command);
    try {
      await fs.access(candidate, fsConstants.X_OK);
      // A same-named directory passes X_OK but cannot spawn; skip it.
      const stats: Stats = await fs.stat(candidate);
      if (!stats.isFile()) continue;
      return { path: candidate, real: await fs.realpath(candidate) };
    } catch {
      // keep searching PATH
    }
  }
  throw new FsError(`exec command not found: "${command}"`, "not-found");
}
