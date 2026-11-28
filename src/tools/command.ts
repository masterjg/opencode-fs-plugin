/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type * as Procage from "procage";
import type { CageOptions, Gap, Relaxation, Violation } from "procage";
import type { TArray, TInteger, TObject, TOptional, TRecord, TString, TUnknown } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import { randomBytes } from "node:crypto";
import * as path from "node:path";
import type { BigIntStats, Stats } from "node:fs";
import { FsError, errorMessage, fromErrno, isMissing } from "../core/errors.js";
import { resolveCommandEnvVars } from "../core/env.js";
import { loadEnvFiles, type EnvFileSource } from "../core/env-file.js";
import { mapLimit } from "../core/parallel.js";
import { RelayControlServer } from "../core/relay-control.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import { collect } from "../core/stream.js";
import { textResult, type RunContext, type ToolSpec } from "../core/types.js";
import type { IO, ToolResult } from "../core/types.js";

/**
 * Proxy settings the child may inherit in addition to the preset's own
 * environment allowlist. They are passed explicitly because the policy's
 * allowlist does not name them. The validated `commandEnvVars`, `commandEnvFiles`,
 * and per-call `envVars` entries are also passed explicitly; no other caller
 * `process.env` variable is, but the preset's allowlist still applies, and a
 * proxy variable may itself carry proxy credentials.
 */
export const EXEC_PROXY_ENV: readonly ["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "NO_PROXY", "http_proxy", "https_proxy", "all_proxy", "no_proxy", "npm_config_proxy", "npm_config_https_proxy", "npm_config_http_proxy", "npm_config_noproxy", "NPM_CONFIG_PROXY", "NPM_CONFIG_HTTPS_PROXY", "NPM_CONFIG_HTTP_PROXY", "NPM_CONFIG_NOPROXY"] = [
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

/**
 * Rejects executable names that contain shell syntax.
 *
 * @param {string} value
 * @returns {boolean}
 */
export function isSafeExecName(value: string): boolean {
  return EXEC_NAME.test(value);
}

/**
 * Containment predicate for canonical absolute paths. `path.relative` handles
 * the filesystem root correctly: for root `/`, relative("/", "/usr") is "usr",
 * while a naive `startsWith(root + path.sep)` becomes `startsWith("//")` and
 * reports a false negative.
 *
 * @param {string} root
 * @param {string} candidate
 * @returns {boolean}
 */
function isWithinRoot(root: string, candidate: string): boolean {
  if (candidate === root) return true;
  const relative: string = path.relative(root, candidate);
  return (
    relative.length > 0 &&
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

type CommandPathResult =
  | { readonly ok: true; readonly real: string }
  | { readonly ok: false; readonly error: FsError };

/**
 * Validate the plugin `commandPaths` option and return canonical directory
 * roots in configured order. This is config-level only: there is no per-call
 * executable path option.
 *
 * Each entry must be a nonempty absolute directory that exists. Entries are
 * canonicalized (so a configuration symlink is trusted at its real target),
 * deduplicated after canonicalization, and must not be the filesystem root or
 * the project root, or a descendant of the project root. Those roots are
 * rejected because the workspace baseline is writable, while `commandPaths`
 * grants only read+exec.
 *
 * @param {unknown} raw
 * @param {string} projectRoot
 * @param {number} concurrency
 * @returns {Promise<string[]>}
 */
export async function resolveCommandPaths(
  raw: unknown,
  projectRoot: string,
  concurrency: number,
): Promise<string[]> {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    throw new FsError("commandPaths must be an array of absolute directory paths.", "invalid");
  }

  const root: string = path.parse(projectRoot).root;
  // Entries are independent, so resolve them in bounded parallel. Each mapper
  // returns a result instead of throwing: errors are then thrown in configured
  // order, so the first configured entry's error always wins regardless of
  // which realpath/stat finished first.
  const results: CommandPathResult[] = await mapLimit(
    raw,
    concurrency,
    async (entry: unknown): Promise<CommandPathResult> => {
      try {
        if (typeof entry !== "string" || entry.length === 0) {
          throw new FsError("commandPaths entries must be non-empty strings.", "invalid");
        }
        if (entry.includes("\0")) {
          throw new FsError("commandPaths entries must not contain NUL bytes.", "invalid");
        }
        if (!path.isAbsolute(entry)) {
          throw new FsError(
            `commandPaths entry must be an absolute directory path: "${entry}".`,
            "invalid",
          );
        }

        let real: string;
        try {
          real = await fs.realpath(entry);
        } catch (error: unknown) {
          /* v8 ignore next */
          if (!isMissing(error)) throw fromErrno(error, "access");
          throw new FsError(`commandPaths entry not found: "${entry}".`, "not-found");
        }
        const stats: Stats = await fs.stat(real);
        if (!stats.isDirectory()) {
          throw new FsError(`commandPaths entry is not a directory: "${entry}".`, "not-directory");
        }
        if (real === root) {
          throw new FsError(
            `commandPaths must not be the filesystem root: "${entry}".`,
            "invalid",
          );
        }
        if (isWithinRoot(projectRoot, real)) {
          throw new FsError(
            `commandPaths must not be the project root or inside it: "${entry}".`,
            "invalid",
          );
        }
        return { ok: true, real };
      } catch (error: unknown) {
        /* v8 ignore next */
        return { ok: false, error: error instanceof FsError ? error : fromErrno(error, "access") };
      }
    },
  );

  const resolved: Set<string> = new Set<string>();
  for (const result of (((results as unknown as Iterable<CommandPathResult>) as unknown as Iterable<CommandPathResult>) as unknown as Iterable<CommandPathResult>)) {
    if (!result.ok) throw result.error;
    resolved.add(result.real);
  }
  return [...resolved];
}

/**
 * Re-exported so callers and tests reach the shared environment validator
 * through the command tool module.
 */
export { resolveCommandEnvVars };

/**
 * Validate the plugin `commandEnvFiles` option and return `EnvFileSource`
 * entries in configured order. Each entry carries the absolute resolved path
 * plus its original zero-based index in the option array; the index is retained
 * across deduplication so diagnostics still name the configured position.
 *
 * Entries must be non-empty strings without NUL bytes. An absolute path is
 * used as given; a relative path resolves against the project (sandbox) root,
 * so a project-local config behaves the same regardless of the server's
 * working directory. OpenCode substitutes `{env:NAME}` before plugin setup, so
 * this option receives the expanded text; an unset variable becomes the empty
 * string, which then fails the non-empty-string check. The plugin performs no
 * substitution of its own and expands no `~`. Existence, readability, and
 * content are
 * checked on every `fs.command` call, not at setup, so a rotated or recreated
 * file applies without a plugin reload. Identical resolved paths are read once;
 * the entry keeps the first configured index for diagnostics.
 *
 * @param {unknown} raw
 * @param {string} projectRoot
 * @returns {EnvFileSource[]}
 */
export function resolveCommandEnvFiles(raw: unknown, projectRoot: string): EnvFileSource[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    throw new FsError("commandEnvFiles must be an array of .env file paths.", "invalid");
  }
  const seen: Set<string> = new Set<string>();
  const files: EnvFileSource[] = [];
  for (const [index, entry] of (((raw.entries() as unknown as Iterable<[number, unknown]>) as unknown as Iterable<[number, unknown]>) as unknown as Iterable<[number, unknown]>)) {
    if (typeof entry !== "string" || entry.length === 0) {
      throw new FsError("commandEnvFiles entries must be non-empty strings.", "invalid");
    }
    if (entry.includes("\0")) {
      throw new FsError("commandEnvFiles entries must not contain NUL bytes.", "invalid");
    }
    const full: string = path.resolve(projectRoot, entry);
    if (seen.has(full)) continue;
    seen.add(full);
    files.push({ path: full, index });
  }
  return files;
}

const Schema: TObject<{ command: TString; args: TOptional<TArray<TString>>; cwd: TOptional<TString>; stdin: TOptional<TString>; timeoutMs: TOptional<TInteger>; envVars: TOptional<TRecord<TString, TUnknown>>; }> = Type.Object(
  {
    command: Type.String({ minLength: 1, description: "Allowlisted executable name, without a path or shell syntax." }),
    args: Type.Optional(Type.Array(Type.String(), { description: "Arguments passed verbatim to the executable." })),
    cwd: Type.Optional(Type.String({ minLength: 1, description: "Working directory inside the project. Default: project root." })),
    stdin: Type.Optional(Type.String({ description: "Text for stdin when the tool is not used in a pipe." })),
    timeoutMs: Type.Optional(
      Type.Integer({ minimum: 100, maximum: 600_000, description: "Timeout in milliseconds. Default: 120000." }),
    ),
    envVars: Type.Optional(
      // The key pattern admits every string and values stay opaque, so TypeBox
      // cannot surface a malformed-key path or a bad-value detail; the shared
      // validator enforces the name/value rules. It never echoes a malformed
      // key or a value, though a valid variable name can appear in its message.
      Type.Record(
        Type.String({ pattern: "^[\\s\\S]*$" }),
        Type.Unknown(),
        {
        description:
          "Object mapping environment variable names to string values. Shallow per-call overlay on the plugin `commandEnvVars` and `commandEnvFiles` values: same name overrides, unspecified values remain. Same rules as the plugin option; `PATH` and `TMPDIR` are refused.",
      },
      ),
    ),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export interface PolicyDocument {
  fs: Array<{ access: string; target: { subpath: string } }>;
  net: string;
  ipc: { unix_sockets: string[] };
  [key: string]: unknown;
}

/**
 * How a run reaches the network: procage's transparent relay on Linux T1, or
 * no networking at all. There is no proxy or all-IP fallback.
 */
export type NetworkMode = "relay" | "disabled";

/** A relay control endpoint handed to procage's cage options. */
export interface RelaySettings {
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

let procage: Promise<typeof Procage> | undefined;

function loadProcage(): Promise<typeof Procage> {
  procage ??= import("procage");
  return procage;
}

export const commandTool: ToolSpec<Input> = {
  name: "command",
  description:
    "Run an executable allowed by fs_command in a procage sandbox without a shell. Direct calls return JSON; " +
    "pipe stages pass raw stdout. An optional per-call `envVars` overwrites selected plugin `commandEnvVars` or " +
    "`commandEnvFiles` values for this invocation only. Trusted executable directories configured by the plugin `commandPaths` option " +
    "are searched before PATH; they are not per-call arguments. On Linux tier T1 every network flow is named " +
    "to the transparent relay, which asks fs_command_network for its exact resource; elsewhere networking is disabled.",
  schema: Schema,
  pipeable: "filter",
  mutates: true,
  async run(ctx: RunContext, input: { timeoutMs?: number; args?: string[]; cwd?: string; stdin?: string; envVars?: { [x: string]: unknown; }; command: string; }, io: IO) : Promise<ToolResult | { stdout: Buffer<ArrayBufferLike>; stderr: string; exitCode: 0 | 1; metadata: { externalPaths: string[]; networkReason?: string; command: string; args: string[]; exitCode: number; signal: string | null; timedOut: boolean; aborted: boolean; sandboxBlocked: boolean; violations: number; network: boolean; networkMode: NetworkMode; networkHosts: string[]; }; }> {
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
    if (ctx.signal.aborted) throw new FsError("command interrupted.", "interrupted");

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

    const executable: { path: string; real: string; } = await resolveExecutable(command, ctx.commandPaths);
    const tempDir: string = await fs.mkdtemp(path.join(ctx.tmpdir, "fs-exec-"));
    try {
      const inputData: Buffer<ArrayBufferLike> | undefined = io.stdin === undefined
        ? input.stdin === undefined ? undefined : Buffer.from(input.stdin)
        : await collect(io.stdin);
      const approvedResources: string[] = [];
      const approved: Array<{ full: string }> = [];
      const assertNetwork: (resource: string) => Promise<void> = async (resource: string): Promise<void> => {
        await ctx.permissionFor("fs_command_network").assertTrusted([resource]);
        if (!approvedResources.includes(resource)) approvedResources.push(resource);
      };
      const base: { command: string; executable: { path: string; real: string; }; args: string[]; cwd: string; timeoutMs: number; allowed: { full: string; }[]; tempDir: string; input: Buffer<ArrayBufferLike> | undefined; commandPaths: readonly string[]; fileEnvVars: Record<string, string>; envVars: Record<string, string>; } = {
        command,
        executable,
        args,
        cwd: cwdTarget.full,
        timeoutMs: input.timeoutMs ?? 120_000,
        allowed: approved,
        tempDir,
        input: inputData,
        commandPaths: ctx.commandPaths,
        fileEnvVars,
        envVars,
      };

      let attempt: RelayAttempt | undefined;
      for (let round: number = 0; round < 12; round++) {
        attempt = await runAttempt(
                          ctx,
                          base,
                          assertNetwork,
                        );
        const deniedPaths: string[] = discoverExternalPaths(ctx, attempt.outcome)
          .filter((candidate: string) : boolean => !approved.some((entry: { full: string; }) : boolean => entry.full === candidate));
        let added: boolean = false;
        for (const candidate of (((deniedPaths as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) {
          const target: ResolvedTarget | undefined = await existingBoundary(ctx, candidate);
          if (target === undefined) continue;
          /* v8 ignore next */
          const stats: Stats | BigIntStats | undefined = await ctx.sandbox.stat(target.full, candidate).catch(() : undefined => undefined);
          /* v8 ignore next */
          if (stats === undefined) continue;
          const boundary: string = stats.isDirectory() ? target.full : path.dirname(target.full);
          const dirTarget: ResolvedTarget = await ctx.sandbox.resolveExisting(boundary, { allowRoot: true });
          if (approved.some((entry: { full: string; }) : boolean => entry.full === dirTarget.full)) continue;
          await ctx.permission.assertExternal([{ target: dirTarget, boundary: dirTarget.full }]);
          approved.push({ full: dirTarget.full });
          added = true;
        }
        if (!added) break;
      }

      /* v8 ignore next */
      if (attempt === undefined) throw new FsError("command produced no result.", "io");
      const outcome: ExecOutcome = attempt.outcome;
      const networkMode: NetworkMode = attempt.mode;
      const networkReason: string | undefined = attempt.reason;

      const metadata: { externalPaths: string[]; networkReason?: string; command: string; args: string[]; exitCode: number; signal: string | null; timedOut: boolean; aborted: boolean; sandboxBlocked: boolean; violations: number; network: boolean; networkMode: NetworkMode; networkHosts: string[]; } = {
        command,
        args,
        exitCode: outcome.exitCode,
        signal: outcome.signal,
        timedOut: outcome.timedOut,
        aborted: outcome.aborted,
        sandboxBlocked: isSandboxBlocked(outcome),
        violations: outcome.violations.length,
        network: networkMode === "relay",
        networkMode,
        networkHosts: approvedResources,
        ...(networkReason === undefined ? {} : { networkReason }),
        externalPaths: approved.map((entry: { full: string; }) : string => entry.full),
      };
      if (io.piped === true) {
        return {
          stdout: outcome.stdout,
          stderr: outcome.stderr.toString("utf8"),
          exitCode: outcome.exitCode === 0 ? 0 : 1,
          metadata,
        };
      }
      const sandboxBlocked: boolean = isSandboxBlocked(outcome);
      const body: { hint?: string; stdout: string; stderr: string; violations: Procage.Violation[]; externalPaths: string[]; networkReason?: string; command: string; args: string[]; exitCode: number; signal: string | null; timedOut: boolean; aborted: boolean; sandboxBlocked: boolean; network: boolean; networkMode: NetworkMode; networkHosts: string[]; } = {
        ...metadata,
        stdout: outcome.stdout.toString("utf8"),
        stderr: outcome.stderr.toString("utf8"),
        violations: outcome.violations,
        ...(sandboxBlocked ? { hint: blockedHint(networkMode) } : {}),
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
    } finally {
      /* v8 ignore next 5 */
      try {
        await fs.rm(tempDir, { recursive: true, force: true });
      } catch {
        /* already gone */
      }
    }
  },
};

interface CagedInput {
  command: string;
  executable: { path: string; real: string };
  args: string[];
  cwd: string;
  timeoutMs: number;
  allowed: Array<{ full: string }>;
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

/**
 * One spawn attempt. The relay control server starts before the cage is built
 * and stays open until the run ends; a recognized unsupported relay backend
 * closes it and retries the same attempt with networking off. A control server
 * that cannot start is treated the same way: without it every flow is refused,
 * so the run keeps networking off instead of failing outright.
 *
 * @param {RunContext} ctx
 * @param {Omit<CagedInput, "relay">} base
 * @param {(resource: string) => Promise<void>} assertNetwork
 * @returns {Promise<RelayAttempt>}
 */
async function runAttempt(
  ctx: RunContext,
  base: Omit<CagedInput, "relay">,
  assertNetwork: (resource: string) => Promise<void>,
): Promise<RelayAttempt> {
  if (ctx.signal.aborted) throw interruptedError();
  const runId: bigint = randomBytes(8).readBigUInt64BE(0);
  const control: RelayControlServer = new RelayControlServer({ runId, assertNetwork });
  let socketPath: string;
  try {
    socketPath = await control.start();
  } catch (error: unknown) {
    // An abort during relay setup must not fall through to an offline child.
    if (ctx.signal.aborted) throw interruptedError();
    // Nothing is granted without the relay, so this fallback cannot mask a
    // denial; it only reports why networking is disabled.
    return {
      outcome: await runCaged(ctx, base),
      mode: "disabled",
      reason: errorMessage(error),
    };
  }
  try {
    if (ctx.signal.aborted) throw interruptedError();
    try {
      return { outcome: await runCaged(ctx, { ...base, relay: { runId, socketPath } }), mode: "relay" };
    } catch (error: unknown) {
      if (!(error instanceof RelayUnsupportedError)) throw error;
      return { outcome: await runCaged(ctx, base), mode: "disabled", reason: error.message };
    }
  } finally {
    await control.close();
  }
}

function interruptedError(): FsError {
  return new FsError("exec interrupted.", "interrupted");
}

async function runCaged(ctx: RunContext, input: CagedInput): Promise<ExecOutcome> {
  let api: typeof Procage;
  try {
    api = await loadProcage();
  } catch (error: unknown) {
    /* v8 ignore next */
    throw new FsError(`exec sandbox is unavailable: ${String(error)}`, "unsupported");
  }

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
  for (const allowed of (((input.allowed as unknown as Iterable<{ full: string; }>) as unknown as Iterable<{ full: string; }>) as unknown as Iterable<{ full: string; }>)) addRule(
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

  let cage: InstanceType<typeof api.Cage>;
  let policy: ReturnType<typeof api.Policy.fromJSON>;
  try {
    policy = api.Policy.fromJSON(doc);
    cage = new api.Cage(policy, cageOptions);
  } catch (error: unknown) {
    if (input.relay !== undefined) {
      const reason: string | undefined = relayGapReason(error, api);
      if (reason !== undefined) throw new RelayUnsupportedError(reason);
    }
    throw new FsError(`exec policy rejected: ${errorMessage(error)}`, "unsupported");
  }

  // The policy's allowlist supplies HOME, LANG, LC_ALL, PATH, TERM, TMPDIR and
  // USER. Explicit values win over that allowlist, so pass only the tool's own
  // TMPDIR, proxy settings, and the validated environment entries:
  // forwarding process.env would defeat the preset's secret filtering.
  // Configured entries, then file-derived entries in configured file order,
  // then the per-call overlay are appended last so they override a same-named
  // proxy value or preset allowlist entry; a later file overrides an earlier
  // one, and the overlay wins over a same-named plugin or file value. PATH and
  // TMPDIR cannot be set by any layer.
  // The transparent relay treats a connection to the proxy as the proxy's own
  // destination (never its CONNECT target), so the proxy's address, or its
  // cached DNS name, is authorized through fs_command_network; the target URL
  // behind the proxy is never treated as approved.
  const envEntries: Array<[string, string]> = [["TMPDIR", input.tempDir]];
  for (const name of (((EXEC_PROXY_ENV as unknown as Iterable<"HTTP_PROXY" | "HTTPS_PROXY" | "ALL_PROXY" | "NO_PROXY" | "http_proxy" | "https_proxy" | "all_proxy" | "no_proxy" | "npm_config_proxy" | "npm_config_https_proxy" | "npm_config_http_proxy" | "npm_config_noproxy" | "NPM_CONFIG_PROXY" | "NPM_CONFIG_HTTPS_PROXY" | "NPM_CONFIG_HTTP_PROXY" | "NPM_CONFIG_NOPROXY">) as unknown as Iterable<"HTTP_PROXY" | "HTTPS_PROXY" | "ALL_PROXY" | "NO_PROXY" | "http_proxy" | "https_proxy" | "all_proxy" | "no_proxy" | "npm_config_proxy" | "npm_config_https_proxy" | "npm_config_http_proxy" | "npm_config_noproxy" | "NPM_CONFIG_PROXY" | "NPM_CONFIG_HTTPS_PROXY" | "NPM_CONFIG_HTTP_PROXY" | "NPM_CONFIG_NOPROXY">) as unknown as Iterable<"HTTP_PROXY" | "HTTPS_PROXY" | "ALL_PROXY" | "NO_PROXY" | "http_proxy" | "https_proxy" | "all_proxy" | "no_proxy" | "npm_config_proxy" | "npm_config_https_proxy" | "npm_config_http_proxy" | "npm_config_noproxy" | "NPM_CONFIG_PROXY" | "NPM_CONFIG_HTTPS_PROXY" | "NPM_CONFIG_HTTP_PROXY" | "NPM_CONFIG_NOPROXY">)) {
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
  for (const [name, value] of (((Object.entries({
    ...ctx.commandEnvVars,
    ...input.fileEnvVars,
    ...input.envVars,
  }) as unknown as Iterable<[string, string]>) as unknown as Iterable<[string, string]>) as unknown as Iterable<[string, string]>)) {
    envEntries.push([name, value]);
  }
  const env: Record<string, string> = Object.fromEntries(envEntries);

  // Attach the listener before the spawn: an abort during the spawn await must
  // still reach the child once it exists. The flag also captures an abort that
  // already arrived during relay setup or cage construction, which a listener
  // attached afterwards would never see.
  let child!: Awaited<ReturnType<typeof cage.spawn>>;
  let aborted: boolean = ctx.signal.aborted;
  const onAbort: () => void = (): void => {
    aborted = true;
    child?.kill();
  };
  ctx.signal.addEventListener(
    "abort",
    onAbort,
    { once: true },
  );
  try {
    // An abort that arrived during relay setup or cage construction must not
    // start a child at all.
    if (aborted) throw interruptedError();
    try {
      child = await cage.spawn([input.executable.path, ...input.args], {
        cwd: input.cwd,
        env,
        stdin: input.input !== undefined,
      });
    } catch (error: unknown) {
      if (aborted || ctx.signal.aborted) throw interruptedError();
      throw new FsError(`exec spawn failed: ${String(error)}`, "unsupported");
    }

    // The abort listener could not kill a child that did not exist yet.
    if (aborted) child.kill();

    try {
      const out: Procage.Exit & { stdout: Buffer; stderr: Buffer; timedOut: boolean; } = await child.output({ timeout: input.timeoutMs, ...(input.input === undefined ? {} : { input: input.input }) });
      const violations: Procage.Violation[] = filterViolations(await child.violations());
      return {
        stdout: out.stdout,
        stderr: out.stderr,
        exitCode: out.timedOut ? 124 : aborted ? 130 : (out.exitCode ?? 1),
        signal: out.signal,
        timedOut: out.timedOut,
        aborted,
        networkMode: input.relay === undefined ? "disabled" : "relay",
        violations,
      };
    } catch (error: unknown) {
      /* v8 ignore next 15 */
      if (aborted || ctx.signal.aborted) {
        return {
          stdout: Buffer.alloc(0),
          stderr: Buffer.alloc(0),
          exitCode: 130,
          signal: null,
          timedOut: false,
          aborted: true,
          networkMode: input.relay === undefined ? "disabled" : "relay",
          violations: [],
        };
      }
      /* v8 ignore next */
      throw new FsError(`exec failed: ${String(error)}`, "unsupported");
    } finally {
      child.close();
    }
  } finally {
    ctx.signal.removeEventListener("abort", onAbort);
  }
}

/**
 * Resolve a denied path to the nearest existing ancestor, so a missing
 * directory or a redacted temp name still yields an approvable boundary.
 * The filesystem root is never exposed.
 *
 * @param {RunContext} ctx
 * @param {string} candidate
 * @returns {Promise<ResolvedTarget | undefined>}
 */
async function existingBoundary(
  ctx: RunContext,
  candidate: string,
): Promise<ResolvedTarget | undefined> {
  let current: string = candidate;
  for (;;) {
    /* v8 ignore next */
    const target: ResolvedTarget | undefined = await ctx.sandbox.resolveExisting(current, { allowRoot: true }).catch(() : undefined => undefined);
    if (target !== undefined) {
      return target.full === path.parse(target.full).root ? undefined : target;
    }
    current = path.dirname(current);
  }
}

function addRule(doc: PolicyDocument, access: string, target: string): void {
  const subpath: string = path.resolve(target);
  if (doc.fs.some((rule: { access: string; target: { subpath: string; }; }) : boolean => rule.access === access && rule.target.subpath === subpath)) return;
  doc.fs.push({ access, target: { subpath } });
}

/**
 * Grant read and exec on explicitly configured command roots. The list is the
 * only source of extra roots; an empty list grants nothing.
 *
 * @param {PolicyDocument} doc
 * @param {readonly string[]} roots
 * @returns {void}
 */
export function addCommandRoots(doc: PolicyDocument, roots: readonly string[]): void {
  for (const root of (((roots as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) {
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

/**
 * Filters procage violations by requested path.
 *
 * @param {readonly Violation[]} violations
 * @returns {Violation[]}
 */
export function filterViolations(violations: readonly Violation[]): Violation[] {
  return violations.filter((violation: Violation) : boolean => {
    if (violation.operation === "network-outbound") return true;
    if (violation.target?.startsWith("/")) return true;
    return /AF_INET|AF_INET6/.test(violation.target ?? "");
  });
}

/**
 * Reports whether an error is a sandbox denial.
 *
 * @param {ExecOutcome} outcome
 * @returns {boolean}
 */
export function isSandboxBlocked(outcome: ExecOutcome): boolean {
  if (outcome.violations.length > 0) return true;
  if (outcome.exitCode === 0) return false;
  return /EACCES|EPERM|EROFS|Permission denied|Read-only file system/i.test(outcome.stderr.toString("utf8"));
}

/**
 * Finds external paths in a denial message.
 *
 * @param {RunContext} ctx
 * @param {ExecOutcome} outcome
 * @returns {string[]}
 */
export function discoverExternalPaths(ctx: RunContext, outcome: ExecOutcome): string[] {
  const found: Set<string> = new Set<string>();
  for (const violation of (((outcome.violations as unknown as Iterable<Procage.Violation>) as unknown as Iterable<Procage.Violation>) as unknown as Iterable<Procage.Violation>)) {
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

/**
 * Resolves an executable through configured paths.
 *
 * @param {string} command
 * @param {readonly string[]} [commandPaths]
 * @returns {Promise<{ path: string; real: string }>}
 */
export async function resolveExecutable(
  command: string,
  commandPaths: readonly string[] = [],
): Promise<{ path: string; real: string }> {
  const directories: string[] = [
    ...commandPaths,
    ...(process.env.PATH ?? "").split(path.delimiter).filter(Boolean),
  ];
  for (const directory of (((directories as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) {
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
