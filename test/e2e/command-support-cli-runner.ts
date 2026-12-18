import { describe, it } from "vitest";
import { magic0, magic1, magic2 } from "../magic-numbers.js";
import { makeSandbox, runSpec, type RunSpecOptions, type RunSpecResult } from "../helpers.js";
import { commandTool } from "../../src/tools/command.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { jsonRecordOf } from "../values.js";
import { NO_VALUE } from "../../src/core/absent.js";
import type { PermissionAssertInput } from "../../src/core/permissions.js";
import { pipeTool } from "../../src/tools/pipe.js";
import type { Sandbox } from "../../src/core/sandbox.js";
import type { ToolSpec } from "../../src/core/types.js";

/** Fixture available to a registered test. */
export interface CommandContext { readonly root: string; readonly sb: Sandbox; }

/** One describe title, test name, and body run against a fresh sandbox. */
export type CaseRow = readonly [title: string, name: string, run: (context: DeepReadonly<CommandContext>) => Promise<void>];

/** Extra command input fields used by node script helpers. */
interface NodeRunInput {
  readonly cwd?: string;
  readonly envVars?: Readonly<Record<string, unknown>>;
  readonly stdin?: string;
  readonly timeoutMs?: number;
}

/**
 * Creates an isolated sandbox for one command test.
 *
 * @returns The sandbox.
 */
const commandSandbox = async function commandSandbox(): Promise<Sandbox> {
  const { sb }: { sb: Sandbox } = await makeSandbox("fs-command-");
  return sb;
};

/**
 * Registers every row under its describe title.
 *
 * @param rows - Titles, test names, and bodies.
 */
export const register = function register(rows: readonly CaseRow[]): void {
  const titles: string[] = [...new Set<string>(rows.map((row: CaseRow): string => row[magic0]))];
  for (const title of titles) {
    describe(title, (): void => {
      for (const row of rows) {
        if (row[magic0] === title) {
          it(row[magic1], async (): Promise<void> => { await row[magic2](await makeSandbox("fs-command-")); });
        }
      }
    });
  }
};

/**
 * Parses the tool stdout as a JSON object.
 *
 * @param result - Tool result wrapper.
 * @returns The parsed JSON record.
 */
const parsed = function parsed(result: DeepReadonly<{ readonly result: { readonly stdout: Buffer } }>): Record<string, unknown> {
  return jsonRecordOf(result.result.stdout.toString());
};

/**
 * Creates a runner for one tool spec.
 *
 * @param spec - Tool under test.
 * @returns A function that runs the spec with `node` allowed by default.
 */
const toolRunner = function toolRunner<I>(
  spec: DeepReadonly<ToolSpec<I>>,
): (sandbox: DeepReadonly<Sandbox>, input: I, options?: DeepReadonly<RunSpecOptions>) => Promise<RunSpecResult<I>> {
  return async (sandbox: DeepReadonly<Sandbox>, input: I, options: DeepReadonly<RunSpecOptions> = {}): Promise<RunSpecResult<I>> =>
    await runSpec(spec, input, sandbox, { allowCommands: ["node"], ...options });
};

const runCommand = toolRunner(commandTool);
const runPipe = toolRunner(pipeTool);

/**
 * Runs `node -e <script>` in the sandbox.
 *
 * @param sandbox - Target sandbox.
 * @param script - Script passed to `-e`.
 * @param options - Extra run options.
 * @returns The tool result.
 */
export const runNode = async function runNode(
  sandbox: DeepReadonly<Sandbox>,
  script: string,
  options: DeepReadonly<RunSpecOptions> = {},
): Promise<RunSpecResult<unknown>> {
  return await runCommand(sandbox, { args: ["-e", script], command: "node" }, options);
};

/**
 * Runs `node -e <script>` with extra command input fields.
 *
 * @param sandbox - Target sandbox.
 * @param script - Script passed to `-e`.
 * @param input - Extra command input fields.
 * @param options - Extra run options.
 * @returns The tool result.
 */
export const runNodeWith = async function runNodeWith(
  sandbox: DeepReadonly<Sandbox>,
  script: string,
  input: DeepReadonly<NodeRunInput>,
  options: DeepReadonly<RunSpecOptions> = {},
): Promise<RunSpecResult<unknown>> {
  return await runCommand(sandbox, { args: ["-e", script], command: "node", ...input }, options);
};

/**
 * Runs a bare command name in the sandbox.
 *
 * @param sandbox - Target sandbox.
 * @param command - Executable name.
 * @param extra - Extra run options.
 * @returns The tool result.
 */
export const runProbe = async function runProbe(
  sandbox: DeepReadonly<Sandbox>,
  command: string,
  extra: DeepReadonly<RunSpecOptions> = {},
): Promise<RunSpecResult<unknown>> {
  return await runCommand(sandbox, { command }, extra);
};

/**
 * Builds a pipe stage that runs `node -e <script>`.
 *
 * @param script - Script passed to `-e`.
 * @param envVars - Per-call environment override for the stage.
 * @returns The pipe stage.
 */
export const nodeStage = function nodeStage(
  script: string,
  envVars?: Readonly<Record<string, unknown>>,
): { readonly args: Readonly<Record<string, unknown>>; readonly tool: string } {
  const args: Record<string, unknown> = { args: ["-e", script], command: "node" };
  if (envVars !== NO_VALUE) { args.envVars = envVars; }
  return { args, tool: "command" };
};

/**
 * Runs a Node script through a command stage followed by `cat`.
 *
 * @param sandbox - Target sandbox.
 * @param script - Script passed to `-e`.
 * @param extra - Extra run options.
 * @returns The tool result.
 */
export const runPipeScript = async function runPipeScript(
  sandbox: DeepReadonly<Sandbox>,
  script: string,
  extra: DeepReadonly<RunSpecOptions> = {},
): Promise<RunSpecResult<unknown>> {
  return await runPipe(sandbox, { stages: [nodeStage(script), { tool: "cat" }] }, extra);
};

/**
 * Runs a Node script with an opaque `envVars` value for validation tests.
 *
 * @param sandbox - Target sandbox.
 * @param script - Script passed to `-e`.
 * @param envVars - Raw per-call environment value.
 * @param options - Extra run options.
 * @returns The tool result.
 */
export const runNodeRaw = async function runNodeRaw(
  sandbox: DeepReadonly<Sandbox>,
  script: string,
  envVars: unknown,
  options: DeepReadonly<RunSpecOptions> = {},
): Promise<RunSpecResult<unknown>> {
  const raw: Record<string, unknown> = { args: ["-e", script], command: "node", envVars };
  return await runSpec(commandTool, raw, sandbox, { allowCommands: ["node"], ...options });
};

/**
 * Reports whether any request granted an external directory below a path.
 *
 * @param result - Tool result.
 * @param directory - Outside directory.
 * @returns Whether a matching `external_directory` grant was requested.
 */
export const externalGranted = function externalGranted(
  result: DeepReadonly<RunSpecResult<unknown>>,
  directory: string,
): boolean {
  return result.requests.some((request: PermissionAssertInput): boolean =>
    request.action === "external_directory" && request.resources.some((resource: string): boolean => resource.includes(directory)));
};

export { commandSandbox, parsed, runCommand, runPipe };
