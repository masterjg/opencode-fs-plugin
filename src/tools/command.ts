import * as path from 'node:path';
import {
  addCommandRoots,
  blockedHint,
  discoverExternalPaths,
  type ExecOutcome,
  executeCommand,
  filterViolations,
  isSafeExecName,
  isSandboxBlocked,
  type PolicyDocument,
  proxyGapReason,
  resolveExecutable,
} from './command-exec.js';
import {
  fromErrno,
  FsError,
  isMissing,
} from '../core/errors.js';
import type {
  IO,
  RunContext,
  ToolResult,
  ToolSpec,
} from '../core/types.js';
import { ONE, ZERO } from '../core/numbers.js';
import type {
  Static,
  TArray,
  TInteger,
  TObject,
  TOptional,
  TRecord,
  TString,
  TUnknown,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import type { EnvFileSource } from '../core/env-file.js';
import { fs } from '../core/runtime.js';
import { mapLimit } from '../core/parallel.js';
import type { Stats } from 'node:fs';
import { timeoutMsField } from '../core/schema-fields.js';
import { typebox } from '../core/typebox.js';
export {
  addCommandRoots,
  blockedHint,
  discoverExternalPaths,
  filterViolations,
  isSafeExecName,
  isSandboxBlocked,
  proxyGapReason,
  resolveExecutable,
};
export type { ExecOutcome, PolicyDocument };
export { resolveCommandEnvVars } from '../core/env.js';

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
const isWithinRoot = (root: string, candidate: string): boolean => {
  if (candidate === root) {
    return true;
  }
  const relative: string = path.relative(root, candidate);
  return (
    relative.length > ZERO && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)
  );
};

/**
 * Keeps a domain error as-is and maps anything else to the access code.
 *
 * @param error -
 * @returns
 */
const toFsError = (error: unknown): FsError => {
  if (error instanceof FsError) {
    return error;
  }
  return fromErrno(error, 'access');
};

/**
 * Rejects entries that are not non-empty strings without NUL bytes. The
 * option name is part of the message, so diagnostics still name the option.
 *
 * @param value -
 * @param option -
 * @returns
 */
const envEntryString = (value: unknown, option: string): string => {
  if (typeof value !== 'string' || value.length === ZERO) {
    throw new FsError(`${option} entries must be non-empty strings.`, 'invalid');
  }
  if (value.includes('\0')) {
    throw new FsError(`${option} entries must not contain NUL bytes.`, 'invalid');
  }
  return value;
};

/**
 * Rejects a root that is not a directory, is `/`, or is inside the project.
 *
 * @param real -
 * @param entry -
 * @param root -
 * @param projectRoot -
 */
const assertCommandPathRoot = async (real: string, entry: string, root: string, projectRoot: string): Promise<void> => {
  const stats: Stats = await fs.stat(real);
  if (!stats.isDirectory()) {
    throw new FsError(`commandPaths entry is not a directory: "${entry}".`, 'not-directory');
  }
  if (real === root) {
    throw new FsError(`commandPaths must not be the filesystem root: "${entry}".`, 'invalid');
  }
  if (isWithinRoot(projectRoot, real)) {
    throw new FsError(`commandPaths must not be the project root or inside it: "${entry}".`, 'invalid');
  }
};
type CommandPathResult = { readonly ok: true; readonly real: string } | { readonly error: FsError; readonly ok: false };

/**
 * Validates one array-valued plugin option and returns its entries in order.
 *
 * @param raw -
 * @param message -
 * @returns
 */
const optionEntries = (raw: unknown, message: string): readonly unknown[] => {
  if (typeof raw === 'undefined') {
    return [];
  }
  if (!Array.isArray(raw)) {
    throw new FsError(message, 'invalid');
  }
  return raw;
};

/**
 * Validates `commandPaths` into canonical, deduplicated directory roots.
 *
 * @param raw -
 * @param projectRoot -
 * @param concurrency -
 * @returns
 */
export const resolveCommandPaths = async (
  raw: unknown,
  projectRoot: string,
  concurrency: number,
): Promise<string[]> => {
  const entries: readonly unknown[] = optionEntries(raw, 'commandPaths must be an array of absolute directory paths.');
  const root: string = path.parse(projectRoot).root;

  // Resolve in parallel but report the first configured error deterministically.
  const results: CommandPathResult[] = await mapLimit(
    entries,
    concurrency,
    async (entry: unknown): Promise<CommandPathResult> => {
      try {
        const candidate: string = envEntryString(entry, 'commandPaths');
        if (!path.isAbsolute(candidate)) {
          throw new FsError(`commandPaths entry must be an absolute directory path: "${candidate}".`, 'invalid');
        }
        const real: string = await fs.realpath(candidate).catch((error: unknown): never => {
          if (!isMissing(error)) {
            throw fromErrno(error, 'access');
          }
          throw new FsError(`commandPaths entry not found: "${candidate}".`, 'not-found');
        });
        await assertCommandPathRoot(
          real,
          candidate,
          root,
          projectRoot,
        );
        return { ok: true, real };
      } catch (error: unknown) {
        return { error: toFsError(error), ok: false };
      }
    },
  );
  const resolved: Set<string> = new Set<string>();
  for (const result of results) {
    if (!result.ok) {
      throw (<{ readonly error: FsError }>result).error;
    }
    resolved.add(result.real);
  }
  return [...resolved];
};

/**
 * Validates `commandEnvFiles` into resolved sources, keeping the first index.
 * Content is read per call, not at setup, so rotation needs no reload.
 *
 * @param raw -
 * @param projectRoot -
 * @returns
 */
export const resolveCommandEnvFiles = (raw: unknown, projectRoot: string): EnvFileSource[] => {
  const entries: readonly unknown[] = optionEntries(raw, 'commandEnvFiles must be an array of .env file paths.');
  const seen: Set<string> = new Set<string>();
  const files: EnvFileSource[] = [];
  for (const [index, entry] of entries.entries()) {
    const full: string = path.resolve(projectRoot, envEntryString(entry, 'commandEnvFiles'));
    if (seen.has(full)) {
      continue;
    }
    seen.add(full);
    files.push({ index, path: full });
  }
  return files;
};

/** The `envVars` key pattern admits every string and values stay opaque, so TypeBox cannot surface a malformed-key path or a bad-value detail; the shared validator enforces the name/value rules. It never echoes a malformed key or a value, though a valid variable name can appear in its message. */
const ENV_VARS_FIELD: TOptional<TRecord<TString, TUnknown>> = typebox.optional(
  typebox.record(typebox.string({ pattern: '^[\\s\\S]*$' }), typebox.unknown(), {
    description:
      'Object mapping environment variable names to string values. Shallow per-call overlay on the plugin `commandEnvVars` and `commandEnvFiles` values: same name overrides, unspecified values remain. Same rules as the plugin option; `PATH` and `TMPDIR` are refused.',
  }),
);
const inputSchema: TObject<{
  args: TOptional<TArray<TString>>;
  command: TString;
  cwd: TOptional<TString>;
  envVars: TOptional<TRecord<TString, TUnknown>>;
  stdin: TOptional<TString>;
  timeoutMs: TOptional<TInteger>;
}> = typebox.object(
  {
    args: typebox.optional(
      typebox.array(typebox.string(), { description: 'Arguments passed verbatim to the executable.' }),
    ),
    command: typebox.string({
      description: 'Allowlisted executable name, without a path or shell syntax.',
      minLength: ONE,
    }),
    cwd: typebox.optional(
      typebox.string({ description: 'Working directory inside the project. Default: project root.', minLength: ONE }),
    ),
    envVars: ENV_VARS_FIELD,
    stdin: typebox.optional(typebox.string({ description: 'Text for stdin when the tool is not used in a pipe.' })),
    timeoutMs: timeoutMsField('Timeout in milliseconds. Default: 120000.'),
  },
  { additionalProperties: false },
);
export const commandTool: ToolSpec<Static<typeof inputSchema>> = {
  description:
    "Run an executable allowed by fs_command in a procage sandbox without a shell. Direct calls return JSON; pipe stages pass raw stdout. An optional per-call `envVars` overwrites selected plugin `commandEnvVars` or `commandEnvFiles` values for this invocation only. Trusted executable directories configured by the plugin `commandPaths` option are searched before PATH; they are not per-call arguments. Network egress uses procage's per-run proxy (transparent for proxy-unaware TCP on Linux tier T1) and asks fs_command_network for each flow's host; IPv4 TCP is supported, while non-DNS UDP/QUIC and IPv6 AAAA-only transparent paths are unsupported.",
  mutates: true,
  name: 'command',
  pipeable: 'filter',
  async run(
    ctx: DeepReadonly<RunContext>,
    input: DeepReadonly<Static<typeof inputSchema>>,
    io: DeepReadonly<IO>,
  ): Promise<ToolResult> {
    return await executeCommand(
      ctx,
      input,
      io,
    );
  },
  schema: inputSchema,
};
