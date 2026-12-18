import * as fs from "node:fs/promises";
import * as path from "node:path";
import { makeSandbox, runSpec, type RunSpecOptions, type RunSpecResult } from "../helpers.js";
import { type PolicyRule, relayState } from "./command-relay-support-success-state.js";
import { commandTool } from "../../src/tools/command.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { jsonRecordOf } from "../values.js";
import { magic0o755 } from "../magic-numbers.js";
import { NO_VALUE } from "../../src/core/absent.js";
import { runtimeEnv } from "../setup-runtime.js";

/** Input of the command tool used by every case. */
interface CommandInput {
  readonly args?: readonly string[];
  readonly command: string;
}

/** A finished command run with its parsed JSON body. */
export interface Outcome {
  readonly body: Record<string, unknown>;
  readonly result: RunSpecResult<CommandInput>;
}

/** Run options and paths contributed by an async fixture. */
export interface Fixture {
  readonly options?: RunSpecOptions;
  readonly paths: readonly string[];
}

/** Assertions over a finished run and its fixture. */
type Verify = (outcome: DeepReadonly<Outcome>, fixture: DeepReadonly<Fixture>) => Promise<void>;

/** One row of the relay success table. */
export interface RelayCase {
  readonly env?: Readonly<Record<string, string>>;
  readonly fixture?: () => Promise<Fixture>;
  readonly input?: CommandInput;
  readonly name: string;
  readonly options?: RunSpecOptions;
  readonly verify: Verify;
}

/** Default child of the relay cases; it never actually runs. */
const NODE_INPUT: CommandInput = { args: ["-e", "process.stdout.write('unused')"], command: "node" };

/**
 * Runs the command tool against a fresh sandbox and parses its body.
 *
 * @param options - Run options merged over the relay defaults.
 * @param input - Command tool input.
 * @returns The tool result and its parsed body.
 */
const launch = async function launch(options: DeepReadonly<RunSpecOptions>, input: CommandInput = NODE_INPUT): Promise<Outcome> {
  const sandbox = await makeSandbox("fs-command-relay-");
  const result: RunSpecResult<CommandInput> = await runSpec(commandTool, input, sandbox.sb, { allowCommands: [input.command], ...options });
  const body: Record<string, unknown> = jsonRecordOf(result.result.stdout.toString(), "relay output");
  return { body, result };
};

/**
 * Groups the recorded permission requests by action.
 *
 * @param result - Finished command run.
 * @returns Granted resources per action, in request order.
 */
export const grantsByAction = function grantsByAction(result: DeepReadonly<RunSpecResult<CommandInput>>): Map<string, string[]> {
  const grouped: Map<string, string[]> = new Map();
  for (const request of result.requests) {
    const granted: string[] = grouped.get(request.action) ?? [];
    grouped.set(request.action, [...granted, ...request.resources]);
  }
  return grouped;
};

/**
 * Returns the recorded policy rules that name one subpath.
 *
 * @param subpath - Canonical target path.
 * @returns Matching rules.
 */
export const rulesFor = function rulesFor(subpath: string): PolicyRule[] {
  const rules: readonly PolicyRule[] = relayState().policy?.fs ?? [];
  return rules.filter((rule: PolicyRule): boolean => rule.target.subpath === subpath);
};

/**
 * Copies the system `true` binary into a directory.
 *
 * @param directory - Target directory.
 * @returns The copied binary path.
 */
export const copyTrueBinary = async function copyTrueBinary(directory: string): Promise<string> {
  const target: string = path.join(directory, "true-binary");
  await fs.copyFile("/usr/bin/true", target);
  await fs.chmod(target, magic0o755);
  return target;
};

/**
 * Applies environment overrides and returns a restore callback.
 *
 * @param values - Variables to set for the case.
 * @returns Restores the previous values, including absence.
 */
const overrideEnv = function overrideEnv(values: Readonly<Record<string, string>>): () => void {
  const keys: string[] = Object.keys(values);
  const previous: [string, string | undefined][] = keys.map((key: string): [string, string | undefined] => [key, runtimeEnv()[key]]);
  Object.assign(runtimeEnv(), values);
  return (): void => {
    for (const [key, value] of previous) {
      if (value === NO_VALUE) {Reflect.deleteProperty(runtimeEnv(), key);}
      else {runtimeEnv()[key] = value;}
    }
  };
};

/**
 * Runs one table row: environment, fixture, launch and verification.
 *
 * @param entry - Row to run.
 * @returns Resolves once the row's assertions pass.
 */
export const runCase = async function runCase(entry: DeepReadonly<RelayCase>): Promise<void> {
  const restore: () => void = entry.env === NO_VALUE ? overrideEnv({}) : overrideEnv(entry.env);
  try {
    const fixture: Fixture = entry.fixture === NO_VALUE ? { paths: [] } : await entry.fixture();
    const outcome: Outcome = await launch({ ...entry.options, ...fixture.options }, entry.input);
    await entry.verify(outcome, fixture);
  } finally {
    restore();
  }
};

/**
 * Builds a relay case row from its non-default fields.
 *
 * @param name - Test name.
 * @param parts - Row fields besides the name.
 * @returns The table row.
 */
export const relayCaseOf = function relayCaseOf(name: string, parts: DeepReadonly<Omit<RelayCase, "name">>): RelayCase {
  return { name, ...parts };
};

/**
 * Builds a case whose relay rejects `fs_command_network`.
 *
 * @param name - Test name.
 * @param verify - Assertions for the denied run.
 * @returns The table row.
 */
export const deniedCase = function deniedCase(name: string, verify: Verify): RelayCase {
  return { name, options: { denyNetwork: true }, verify };
};
