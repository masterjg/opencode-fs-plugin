import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  runSpec,
  type RunSpecOptions,
  type RunSpecResult,
} from './helpers.js';
import type { ToolResult, ToolSpec } from '../src/core/types.js';
import type { DeepReadonly } from '../src/core/readonly.js';
import { eachSequential } from '../src/core/sequential.js';
import { NO_VALUE } from '../src/core/absent.js';
import { pathExists } from '../src/core/fsutil.js';
import type { Sandbox } from '../src/core/sandbox.js';

/** Any tool spec, erased so one case table can mix tools. */
export type AnySpec = DeepReadonly<ToolSpec<never>>;

/** Fixture context shared by every case in one table. */
export interface CaseContext {
  readonly root: string;
  readonly sb: Sandbox;
}

/** Assertions applied to one successful tool run. */
export type CaseExpectation = {
  readonly before?: (context: DeepReadonly<CaseContext>) => void | Promise<void>;
  readonly check?: (
    result: DeepReadonly<RunSpecResult<never>>,
    context: DeepReadonly<CaseContext>,
  ) => void | Promise<void>;
} & {
  readonly error?: string;
  readonly exists?: readonly { readonly path: string; readonly value: boolean }[];
  readonly exitCode?: number;
  readonly file?: { readonly content: string | Buffer; readonly path: string };
} & {
  readonly metadata?: Record<string, unknown>;
  readonly options?: RunSpecOptions;
  readonly stderrContains?: string;
  readonly stdin?: string;
} & {
  readonly stdoutContains?: string;
  readonly stdoutEquals?: string;
} & {
  readonly stdoutMatches?: RegExp;
  readonly stdoutTrimEquals?: string;
  readonly symlink?: { readonly path: string; readonly target: string };
};

/** One named tool invocation and its expected result. */
export interface ToolCase extends CaseExpectation {
  readonly input: unknown;
  readonly name: string;
  readonly spec: AnySpec;
}

/** Builds one tool case row from an invocation and its expectation. */
export const toolCase = (
  name: string,
  spec: AnySpec,
  input: unknown,
  expectation: DeepReadonly<CaseExpectation | string> = {},
): ToolCase => {
  if (typeof expectation === 'string') {
    return { ...{ error: expectation, input }, ...{ name, spec } };
  }
  return {
    input,
    name,
    spec,
    ...expectation,
  };
};

/** Wraps text as a single-chunk stdin async iterable. */
const stdinOf = async function *stdinOf(text: string): AsyncGenerator<Buffer> {
  await Promise.resolve();
  yield Buffer.from(text);
};

/** Checks captured stdout text against the row assertions. */
const assertStdout = function assertStdout(item: DeepReadonly<ToolCase>, stdout: string): void {
  if (typeof item.stdoutEquals === 'string') {
    expect(stdout).toBe(item.stdoutEquals);
  }
  const trimmed: string | undefined = item.stdoutTrimEquals;
  if (typeof trimmed !== 'undefined') {
    expect(stdout.trim()).toBe(trimmed);
  }
  if (item.stdoutContains !== NO_VALUE) {
    expect(stdout.includes(item.stdoutContains)).toBe(true);
  }
  if (item.stdoutMatches instanceof RegExp) {
    expect(stdout).toMatch(item.stdoutMatches);
  }
};

/** Checks exit code, stderr and metadata expectations. */
const assertOutputs = function assertOutputs(item: DeepReadonly<ToolCase>, result: DeepReadonly<ToolResult>): void {
  const code: number | undefined = item.exitCode;
  if (code !== NO_VALUE) {
    expect(result.exitCode).toBe(code);
  }
  if (item.stderrContains !== NO_VALUE) {
    expect(result.stderr).toBeDefined();
    expect(result.stderr ?? '').toContain(item.stderrContains);
  }
  if (item.metadata !== NO_VALUE) {
    expect(result.metadata).toMatchObject(item.metadata);
  }
};

/** Checks file, symlink and existence expectations under a root. */
const assertFiles = async function assertFiles(
  item: DeepReadonly<ToolCase>,
  context: DeepReadonly<CaseContext>,
  root: string = context.root,
): Promise<void> {
  if (item.file !== NO_VALUE) {
    expect(await fs.readFile(path.join(root, item.file.path), 'utf8')).toBe(item.file.content);
  }
  if (item.symlink !== NO_VALUE) {
    expect(await fs.readlink(path.join(root, item.symlink.path))).toBe(item.symlink.target);
  }
  await eachSequential(item.exists ?? [], async (check): Promise<void> => {
    expect(await pathExists(path.join(root, check.path))).toBe(check.value);
  });
};

/** Runs a case against a fresh fixture context and checks its result. */
const runCase = async (item: DeepReadonly<ToolCase>, setup: () => Promise<CaseContext>): Promise<void> => {
  const context: CaseContext = await setup();
  if (typeof item.before === 'function') {
    await item.before(context);
  }
  const options: RunSpecOptions
    = item.stdin === NO_VALUE ? item.options ?? {} : { ...item.options, stdin: stdinOf(item.stdin) };
  const invoke = async (): Promise<RunSpecResult<never>> => await runSpec(
    item.spec,
    item.input,
    context.sb,
    options,
  );
  if (item.error !== NO_VALUE) {
    await expect(invoke()).rejects.toMatchObject({ code: item.error });
    return;
  }
  const result: RunSpecResult<never> = await invoke();
  assertStdout(item, result.result.stdout.toString());
  assertOutputs(item, result.result);
  await assertFiles(item, context);
  if (item.check !== NO_VALUE) {
    await item.check(result, context);
  }
};

/** Registers each case row as a test in its own describe block. */
export const defineToolCases = function defineToolCases(
  title: string,
  setup: () => Promise<CaseContext>,
  cases: DeepReadonly<readonly ToolCase[]>,
): void {
  describe(title, (): void => {
    for (const item of cases) {
      it(item.name, async (): Promise<void> => {
        await runCase(item, setup);
      });
    }
  });
};
