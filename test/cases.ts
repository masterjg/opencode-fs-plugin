import { describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { Sandbox } from "../src/core/sandbox.js";
import type { ToolSpec, ToolResult } from "../src/core/types.js";
import { runSpec, type RunSpecOptions, type RunSpecResult } from "./helpers.js";

/** Any tool spec, erased so one case table can mix tools. */
export type AnySpec = ToolSpec<never>;

/** Fixture context shared by every case in one table. */
export interface CaseContext {
  readonly root: string;
  readonly sb: Sandbox;
}

/** Assertions applied to one successful tool run. */
export interface CaseExpectation {
  readonly stdoutContains?: string;
  readonly stdoutEquals?: string;
  readonly stdoutTrimEquals?: string;
  readonly stdoutMatches?: RegExp;
  readonly stderrContains?: string;
  readonly metadata?: Record<string, unknown>;
  readonly exitCode?: number;
  readonly file?: { readonly path: string; readonly content: string | Buffer };
  readonly link?: { readonly path: string; readonly target: string };
  readonly exists?: readonly { readonly path: string; readonly value: boolean }[];
  readonly stdin?: string;
  readonly options?: RunSpecOptions;
  readonly before?: (context: CaseContext) => void | Promise<void>;
  /** Expected stable error code; the run must reject. */
  readonly error?: string;
  readonly check?: (result: RunSpecResult<never>, context: CaseContext) => void | Promise<void>;
}

/** One named tool invocation and its expected result. */
export interface ToolCase extends CaseExpectation {
  readonly name: string;
  readonly spec: AnySpec;
  readonly input: unknown;
}

/**
 * Builds one table row.
 *
 * @param name - Test name.
 * @param spec - Tool under test.
 * @param input - Raw tool input.
 * @param expectation - Assertions for the run, or an expected error code.
 * @returns The case row.
 */
export function toolCase(
  name: string,
  spec: AnySpec,
  input: unknown,
  expectation: CaseExpectation | string = {},
): ToolCase {
  if (typeof expectation === "string") return { name, spec, input, error: expectation };
  return {
    name,
    spec,
    input,
    ...expectation,
  };
}

/**
 * Registers one test per case against a shared fixture factory.
 *
 * @param title - Describe title.
 * @param setup - Creates the fixture context for one test.
 * @param cases - Case table.
 */
export function defineToolCases(
  title: string,
  setup: () => Promise<CaseContext>,
  cases: readonly ToolCase[],
): void {
  describe(title, () : void => {
    for (const item of cases) {
      it(item.name, async () : Promise<void> => {
        await runCase(item, setup);
      });
    }
  });
}

/**
 * Runs one case and applies its expectations.
 *
 * @param item - Case row.
 * @param setup - Fixture factory.
 */
async function runCase(item: ToolCase, setup: () => Promise<CaseContext>): Promise<void> {
  const context: CaseContext = await setup();
  if (item.before !== undefined) await item.before(context);
  const options: RunSpecOptions = item.stdin === undefined
    ? (item.options ?? {})
    : { ...item.options, stdin: stdinOf(item.stdin) };
  /**
   * Invokes the tool.
   *
   * @returns The tool result.
   */
  const invoke: () => Promise<RunSpecResult<never>> = async () : Promise<RunSpecResult<never>> =>
    runSpec(item.spec, item.input, context.sb, options);
  if (item.error !== undefined) {
    await expect(invoke()).rejects.toMatchObject({ code: item.error });
    return;
  }
  const result: RunSpecResult<never> = await invoke();
  assertStdout(item, result.result.stdout.toString());
  assertOutputs(item, result.result);
  await assertFiles(item, context);
  if (item.check !== undefined) await item.check(result, context);
}

/**
 * Applies textual and metadata assertions.
 *
 * @param item - Case row.
 * @param result - Tool result.
 */
function assertOutputs(item: ToolCase, result: ToolResult): void {
  if (item.exitCode !== undefined) expect(result.exitCode).toBe(item.exitCode);
  if (item.stderrContains !== undefined) expect(result.stderr.toString()).toContain(item.stderrContains);
  if (item.metadata !== undefined) expect(result.metadata).toMatchObject(item.metadata);
}

/**
 * Applies stdout assertions.
 *
 * @param item - Case row.
 * @param stdout - Tool stdout text.
 */
function assertStdout(item: ToolCase, stdout: string): void {
  if (item.stdoutEquals !== undefined) expect(stdout).toBe(item.stdoutEquals);
  if (item.stdoutTrimEquals !== undefined) expect(stdout.trim()).toBe(item.stdoutTrimEquals);
  if (item.stdoutContains !== undefined) expect(stdout).toContain(item.stdoutContains);
  if (item.stdoutMatches !== undefined) expect(stdout).toMatch(item.stdoutMatches);
}

/**
 * Applies filesystem assertions.
 *
 * @param item - Case row.
 * @param context - Fixture context.
 */
async function assertFiles(item: ToolCase, context: CaseContext): Promise<void> {
  if (item.file !== undefined) {
    expect(await fs.readFile(path.join(context.root, item.file.path), "utf8")).toBe(item.file.content);
  }
  if (item.link !== undefined) expect(await fs.readlink(path.join(context.root, item.link.path))).toBe(item.link.target);
  for (const check of item.exists ?? []) expect(await pathExists(path.join(context.root, check.path))).toBe(check.value);
}

/**
 * Wraps fixed text as a stdin stream.
 *
 * @param text - Stdin content.
 * @returns The stream wrapper accepted by `runSpec`.
 */
function stdinOf(text: string): AsyncIterable<Buffer> {
  return (async function* () : AsyncGenerator<Buffer> {
    yield Buffer.from(text);
  })();
}

/**
 * Reports whether a path exists without following symlinks.
 *
 * @param target - Path to test.
 * @returns Whether the path exists.
 */
async function pathExists(target: string): Promise<boolean> {
  try {
    await fs.lstat(target);
    return true;
  } catch {
    return false;
  }
}
