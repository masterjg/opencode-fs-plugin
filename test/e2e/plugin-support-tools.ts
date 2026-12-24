import * as path from 'node:path';
import { expect, it } from 'vitest';
import {
  type FakeEditor,
  makePluginHarness,
  makeToolContext,
} from '../helpers.js';
import {
  type Harness,
  renderedOf,
  setupContext,
  type TestCase,
  type Tool,
  type ToolResult,
} from './plugin-support-harness.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { mv } from '../magic-numbers.js';
import plugin from '../../src/index.js';

type EditorView = DeepReadonly<FakeEditor>;
type Options = Readonly<Record<string, unknown>>;
type Pattern = DeepReadonly<RegExp>;

/** Finds a registered tool by name. */
export const findTool = function findTool(editor: EditorView, name: string): Tool | undefined {
  return editor.tools.find((entry: DeepReadonly<Tool>): boolean => entry.name === name);
};

/** One tool invocation request. */
export type ToolRequest = Readonly<{ input: unknown; name: string }>;

type ToolRunner = (editor: EditorView, request: ToolRequest) => Promise<ToolResult>;

/** Executes a registered tool from a request record. */
export const runToolRequest: ToolRunner = async (editor, request) => {
  const tool: Tool | undefined = findTool(editor, request.name);
  return renderedOf(await tool?.execute(request.input, makeToolContext()));
};

type ToolInvoker = (
  editor: EditorView,
  name: string,
  input: unknown,
) => Promise<ToolResult>;

/** Executes a registered tool with the fake tool context. */
export const runTool: ToolInvoker = async (
  editor,
  name,
  input,
): Promise<ToolResult> => await runToolRequest(editor, { input, name });

/** Executes a Node one-liner through the command tool. */
export const runNode = async (editor: EditorView, script: string): Promise<ToolResult> => await runTool(
  editor,
  'command',
  { args: ['-e', script], command: 'node' },
);

/** Waits for a background job to finish. */
export const waitJob = async (editor: EditorView, jobId: string): Promise<ToolResult> => {
  const request: unknown = {
    id: jobId,
    timeoutMs: mv('magic5000'),
    wait: true,
  };
  return await runTool(
    editor,
    'job',
    request,
  );
};

type SetupRejectionCheck = (
  ...args: readonly [
root: string,
options: Options,
pattern: Pattern,
  ]
) => Promise<void>;

/** Asserts that plugin setup rejects the provided options. */
export const expectSetupRejection: SetupRejectionCheck = async (root, options, pattern): Promise<void> => {
  const harness: Harness = makePluginHarness(root, options);
  const context = setupContext(harness.context);
  await expect(plugin.setup(context)).rejects.toThrow(pattern);
};

/** Input for checking every value of one plugin option. */
export interface OptionRejectionCheck {
  readonly option: string;
  readonly pattern: Pattern;
  readonly root: string;
  readonly values: readonly unknown[];
}

/** Asserts that plugin setup rejects each value for one option. */
export const expectOptionRejections = async (check: OptionRejectionCheck): Promise<void> => {
  await eachSequential(check.values, async (value: unknown): Promise<void> => {
    await expectSetupRejection(
      check.root,
      { [check.option]: value },
      check.pattern,
    );
  });
};

type JobOptions = (
  root: string,
  dir: string,
  extra?: Options,
) => Record<string, unknown>;

/** Builds command plugin options with a job directory. */
export const jobOptions: JobOptions = (root, dir, extra = {}) => {
  const options: Record<string, unknown> = { commandPaths: [dir], jobDir: path.join(root, 'jobs') };
  return { ...options, ...extra };
};

/** Registers test cases. */
export const register = function register(cases: DeepReadonly<Iterable<TestCase>>): void {
  for (const testCase of cases) {
    it(testCase.name, testCase.run);
  }
};
