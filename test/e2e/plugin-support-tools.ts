import * as path from "node:path";
import { expect, it } from "vitest";
import { type FakeEditor, makePluginHarness, makeToolContext } from "../helpers.js";
import { renderedOf, setupContext, type TestCase, type Tool, type ToolResult } from "./plugin-support-harness.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { eachSequential } from "../../src/core/sequential.js";
import { magic5000 } from "../magic-numbers.js";
import plugin from "../../src/index.js";

/**
 * Finds a registered tool by name.
 *
 * @param editor - Fake editor.
 * @param name - Registered tool name.
 * @returns The tool, when present.
 */
export const findTool = function findTool(editor: DeepReadonly<FakeEditor>, name: string): Tool | undefined {
  return editor.tools.find((entry: DeepReadonly<Tool>): boolean => entry.name === name);
};

/**
 * Executes a registered tool with the fake tool context.
 *
 * @param editor - Fake editor.
 * @param name - Registered tool name.
 * @param input - Tool input.
 * @returns The rendered result.
 */
export const runTool = async function runTool(editor: DeepReadonly<FakeEditor>, name: string, input: unknown): Promise<ToolResult> {
  const tool: Tool | undefined = findTool(editor, name);
  return renderedOf(await tool?.execute(input, makeToolContext()));
};

/**
 * Executes a Node one-liner through the command tool.
 *
 * @param editor - Fake editor.
 * @param script - Node script.
 * @returns The rendered result.
 */
export const runNode = async function runNode(editor: DeepReadonly<FakeEditor>, script: string): Promise<ToolResult> {
  return await runTool(editor, "command", { args: ["-e", script], command: "node" });
};

/**
 * Waits for a background job to finish.
 *
 * @param editor - Fake editor.
 * @param jobId - Job id.
 * @returns The rendered result.
 */
export const waitJob = async function waitJob(editor: DeepReadonly<FakeEditor>, jobId: string): Promise<ToolResult> {
  const tool: Tool | undefined = findTool(editor, "job");
  return renderedOf(await tool?.execute({ id: jobId, timeoutMs: magic5000, wait: true }, makeToolContext()));
};

/**
 * Asserts that plugin setup rejects the provided options.
 *
 * @param root - Sandbox root.
 * @param options - Plugin options.
 * @param pattern - Expected rejection message pattern.
 */
export const expectSetupRejection = async function expectSetupRejection(
  root: string,
  options: DeepReadonly<Record<string, unknown>>,
  pattern: DeepReadonly<RegExp>,
): Promise<void> {
  const harness = makePluginHarness(root, options);
  await expect(plugin.setup(setupContext(harness.context))).rejects.toThrow(pattern);
};

/**
 * Asserts that plugin setup rejects each value for one option.
 *
 * @param root - Sandbox root.
 * @param option - Plugin option name.
 * @param values - Rejected values.
 * @param pattern - Expected rejection message pattern.
 */
export const expectOptionRejections = async function expectOptionRejections(
  root: string,
  option: string,
  values: DeepReadonly<Iterable<unknown>>,
  pattern: DeepReadonly<RegExp>,
): Promise<void> {
  await eachSequential(values, async (value: unknown): Promise<void> => {
    await expectSetupRejection(root, { [option]: value }, pattern);
  });
};

/**
 * Builds command plugin options with a job directory.
 *
 * @param root - Sandbox root.
 * @param dir - Command directory.
 * @param extra - Additional options.
 * @returns The plugin options.
 */
export const jobOptions = function jobOptions(root: string, dir: string, extra: DeepReadonly<Record<string, unknown>> = {}): Record<string, unknown> {
  return {
    commandPaths: [dir],
    jobDir: path.join(root, "jobs"),
    ...extra,
  };
};

/**
 * Registers test cases.
 *
 * @param cases - Test cases.
 */
export const register = function register(cases: DeepReadonly<Iterable<TestCase>>): void {
  for (const testCase of cases) {
    it(testCase.name, testCase.run);
  }
};
