import { Type, type Static } from "@sinclair/typebox";
import { timeoutMsField } from "../core/schema-fields.js";
import type { TArray, TInteger, TObject, TOptional, TRecord, TString, TUnknown } from "@sinclair/typebox";
import { fs } from "../core/runtime.js";
import * as path from "node:path";
import type { Stats } from "node:fs";
import { FsError, fromErrno, isMissing } from "../core/errors.js";
import type { EnvFileSource } from "../core/env-file.js";
import { mapLimit } from "../core/parallel.js";
import type { RunContext, ToolSpec } from "../core/types.js";
import type { IO, ToolResult } from "../core/types.js";
import { executeCommand } from "./command-exec.js";

export {
  addCommandRoots,
  blockedHint,
  discoverExternalPaths,
  filterViolations,
  isSafeExecName,
  isSandboxBlocked,
  relayGapReason,
  resolveExecutable,
} from "./command-exec.js";
export type { ExecOutcome, PolicyDocument } from "./command-exec.js";
export { resolveCommandEnvVars } from "../core/env.js";

/**
 * Containment predicate for canonical absolute paths. `path.relative` handles
 * the filesystem root correctly: for root `/`, relative("/", "/usr") is "usr",
 * while a naive `startsWith(root + path.sep)` becomes `startsWith("//")` and
 * reports a false negative.
 *
 * @param root -
 * @param candidate -
 * @returns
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

/**
 * Rejects entries that are not non-empty strings without NUL bytes. The
 * option name is part of the message, so diagnostics still name the option.
 *
 * @param value -
 * @param option -
 * @returns
 */
function envEntryString(value: unknown, option: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new FsError(`${option} entries must be non-empty strings.`, "invalid");
  }
  if (value.includes("\0")) {
    throw new FsError(`${option} entries must not contain NUL bytes.`, "invalid");
  }
  return value;
}

/** Rejects a root that is not a directory, is `/`, or is inside the project.
 *
 * @param real -
 * @param entry -
 * @param root -
 * @param projectRoot -
 * @returns
 */
async function assertCommandPathRoot(
  real: string,
  entry: string,
  root: string,
  projectRoot: string,
): Promise<void> {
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
}

type CommandPathResult =
  | { readonly ok: true; readonly real: string }
  | { readonly ok: false; readonly error: FsError };

/**
 * Validates one array-valued plugin option and returns its entries in order.
 *
 * @param raw -
 * @param message -
 * @returns
 */
function optionEntries(raw: unknown, message: string): readonly unknown[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw new FsError(message, "invalid");
  return raw;
}

/**
 * Validates `commandPaths` into canonical, deduplicated directory roots.
 *
 * @param raw -
 * @param projectRoot -
 * @param concurrency -
 * @returns
 */
export async function resolveCommandPaths(
  raw: unknown,
  projectRoot: string,
  concurrency: number,
): Promise<string[]> {
  const entries: readonly unknown[] = optionEntries(
    raw,
    "commandPaths must be an array of absolute directory paths.",
  );
  const root: string = path.parse(projectRoot).root;
  // Resolve in parallel but report the first configured error deterministically.
  const results: CommandPathResult[] = await mapLimit(
    entries,
    concurrency,
    async (entry: unknown): Promise<CommandPathResult> => {
      try {
        const candidate: string = envEntryString(entry, "commandPaths");
        if (!path.isAbsolute(candidate)) {
          throw new FsError(
            `commandPaths entry must be an absolute directory path: "${candidate}".`,
            "invalid",
          );
        }

        let real: string;
        try {
          real = await fs.realpath(candidate);
        } catch (error: unknown) {
          if (!isMissing(error)) throw fromErrno(error, "access");
          throw new FsError(`commandPaths entry not found: "${candidate}".`, "not-found");
        }
        await assertCommandPathRoot(
          real,
          candidate,
          root,
          projectRoot,
        );
        return { ok: true, real };
      } catch (error: unknown) {
        return { ok: false, error: error instanceof FsError ? error : fromErrno(error, "access") };
      }
    },
  );

  const resolved: Set<string> = new Set<string>();
  for (const result of results) {
    if (!result.ok) throw result.error;
    resolved.add(result.real);
  }
  return [...resolved];
}

/**
 * Validates `commandEnvFiles` into resolved sources, keeping the first index.
 * Content is read per call, not at setup, so rotation needs no reload.
 *
 * @param raw -
 * @param projectRoot -
 * @returns
 */
export function resolveCommandEnvFiles(raw: unknown, projectRoot: string): EnvFileSource[] {
  const entries: readonly unknown[] = optionEntries(
    raw,
    "commandEnvFiles must be an array of .env file paths.",
  );
  const seen: Set<string> = new Set<string>();
  const files: EnvFileSource[] = [];
  const indexed: Iterable<[number, unknown]> = entries.entries();
  for (const [index, entry] of indexed) {
    const full: string = path.resolve(projectRoot, envEntryString(entry, "commandEnvFiles"));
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
    timeoutMs: timeoutMsField("Timeout in milliseconds. Default: 120000."),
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

export const commandTool: ToolSpec<Input> = {
  name: "command",
  description:
    "Run an executable allowed by fs_command in a procage sandbox without a shell. Direct calls return JSON; " +
    "pipe stages pass raw stdout. An optional per-call `envVars` overwrites selected plugin `commandEnvVars` or " +
    "`commandEnvFiles` values for this invocation only. Trusted executable directories configured by the plugin `commandPaths` option " +
    "are searched before PATH; they are not per-call arguments. On Linux tier T1 every network flow is named " +
    "to the transparent relay, which asks fs_command_network for its exact resource; elsewhere networking is disabled.",
  schema: Schema,
  mutates: true,
  pipeable: "filter",
  async run(ctx: RunContext, input: Input, io: IO) : Promise<ToolResult> {
    return await executeCommand(
      ctx,
      input,
      io,
    );
  },
};
