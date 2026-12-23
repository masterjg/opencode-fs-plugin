import { describe, it } from 'vitest';
import {
  magic0,
  magic1,
  magic2,
} from '../magic-numbers.js';
import {
  makeSandbox,
  runSpec,
  type RunSpecOptions,
  type RunSpecResult,
} from '../helpers.js';
import { commandTool } from '../../src/tools/command.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { jsonRecordOf } from '../values.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import { pipeTool } from '../../src/tools/pipe.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import type { ToolSpec } from '../../src/core/types.js';

/** One asynchronous command test body. */
export type CaseRun = (context: DeepReadonly<{ root: string; sb: Sandbox }>) => Promise<void>;

/** One describe title, test name, and body run against a fresh sandbox. */
export type CaseRow = Readonly<readonly [
title: string,
name: string,
run: CaseRun,
]>;

/**
 * Builds one command test row.
 *
 * @param title - Describe title.
 * @param name - Test name.
 * @param run - Test body.
 * @returns The row.
 */
export const commandCase = (
  title: string,
  name: string,
  run: CaseRun,
): CaseRow => [
  title,
  name,
  run,
];

/** Extra command input fields used by node script helpers. */
interface NodeRunInput {
  readonly cwd?: string;
  readonly envVars?: Readonly<Record<string, unknown>>;
  readonly stdin?: string;
  readonly timeoutMs?: number;
}

type SandboxRef = DeepReadonly<Sandbox>;
type RunOptions = DeepReadonly<RunSpecOptions>;
type Outcome = Promise<RunSpecResult<unknown>>;
interface Stage {
  readonly args: Readonly<Record<string, unknown>>;
  readonly tool: string;
}
type CommandInput = Parameters<typeof runCommand> extends readonly [
  unknown,
  infer Input,
  ...unknown[],
] ? Input : never;

/** Creates an isolated sandbox for one command test. */
const commandSandbox = async (): Promise<Sandbox> => {
  const { sb }: { sb: Sandbox } = await makeSandbox('fs-command-');
  return sb;
};

/**
 * Registers every row under its describe title.
 *
 * @param rows - Titles, test names, and bodies.
 */
export const register = (rows: readonly CaseRow[]): void => {
  const titles: string[] = [...new Set<string>(rows.map((row: CaseRow): string => row[magic0]))];
  for (const title of titles) {
    describe(title, (): void => {
      for (const row of rows) {
        if (row[magic0] === title) {
          it(row[magic1], async (): Promise<void> => {
            await row[magic2](await makeSandbox('fs-command-'));
          });
        }
      }
    });
  }
};

/** Parses the tool stdout as a JSON object. */
const parsed = (result: DeepReadonly<{ readonly result: { readonly stdout: Buffer } }>): Record<string, unknown> =>
  jsonRecordOf(result.result.stdout.toString());

/**
 * Creates a runner for one tool spec.
 *
 * @param spec - Tool under test.
 * @returns A function that runs the spec with `node` allowed by default.
 */
const toolRunner = function toolRunner<I>(
  spec: DeepReadonly<ToolSpec<I>>,
): (
  sandbox: SandboxRef,
  input: I,
  options?: RunOptions,
) => Promise<RunSpecResult<I>> {
  return async (sandbox: SandboxRef, input: I, options: RunOptions = {}): Promise<RunSpecResult<I>> =>
    await runSpec(
      spec,
      input,
      sandbox,
      { allowCommands: ['node'], ...options },
    );
};

const runCommand = toolRunner(commandTool);
const runPipe = toolRunner(pipeTool);

/** Runs `node -e <script>` with extra command input fields. */
export const runNodeWith = async (
  sandbox: SandboxRef,
  script: string,
  input: DeepReadonly<NodeRunInput>,
  options: RunOptions = {},
): Outcome =>
  await runCommand(
    sandbox,
    {
      args: ['-e', script],
      command: 'node',
      ...input,
    },
    options,
  );

/** Runs `node -e <script>` in the sandbox. */
export const runNode = async function runNode(sandbox: SandboxRef, script: string, options: RunOptions = {}): Outcome {
  return await runNodeWith(
    sandbox,
    script,
    {},
    options,
  );
};

/** Runs a bare command name in the sandbox. */
export const runProbe: (
  sandbox: SandboxRef,
  command: string,
  extra?: RunOptions,
) => Outcome = async (
  sandbox: SandboxRef,
  command: string,
  extra?: RunOptions,
): Outcome => await runCommand(
  sandbox,
  { command },
  extra,
);

/**
 * Builds a pipe stage that runs `node -e <script>`.
 *
 * @param script - Script passed to `-e`.
 * @param envVars - Per-call environment override for the stage.
 * @returns The pipe stage.
 */
export const nodeStage = function nodeStage(script: string, envVars?: Readonly<Record<string, unknown>>): Stage {
  const args: CommandInput & Record<string, unknown> = {
    args: ['-e', script],
    command: 'node',
    ...envVars === NO_VALUE ? {} : { envVars },
  };
  return { args, tool: 'command' };
};

/** Runs a Node script through a command stage followed by `cat`. */
export const runPipeScript = async (sandbox: SandboxRef, script: string, extra?: RunOptions): Outcome =>
  await runPipe(
    sandbox,
    { stages: [nodeStage(script), { tool: 'cat' }] },
    extra,
  );

/** Runs a Node script with an opaque `envVars` value for validation tests. */
export const runNodeRaw = async function runNodeRaw(
  sandbox: SandboxRef,
  script: string,
  envVars: unknown,
  options: RunOptions = {},
): Outcome {
  const raw: Record<string, unknown> = {
    args: ['-e', script],
    command: 'node',
    envVars,
  };
  return await runSpec(
    commandTool,
    raw,
    sandbox,
    { allowCommands: ['node'], ...options },
  );
};

/**
 * Reports whether any request granted an external directory below a path.
 *
 * @param result - Tool result.
 * @param directory - Outside directory.
 * @returns Whether a matching `external_directory` grant was requested.
 */
export const externalGranted = (result: DeepReadonly<RunSpecResult<unknown>>, directory: string): boolean =>
  result.requests.some(
    (request: DeepReadonly<PermissionAssertInput>): boolean =>
      request.action === 'external_directory'
      && request.resources.some((resource: string): boolean => resource.includes(directory)),
  );

export {
  commandSandbox,
  parsed,
  runCommand,
  runPipe,
};
