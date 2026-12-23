import * as path from 'node:path';
import { expect, it } from 'vitest';
import {
  type FakeEditor,
  makePluginHarness,
  makeToolContext,
} from '../helpers.js';
import {
  renderedOf,
  setupContext,
  type TestCase,
  type Tool,
  type ToolResult,
} from './plugin-support-harness.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { magic5000 } from '../magic-numbers.js';
import plugin from '../../src/index.js';

type EditorView = DeepReadonly<FakeEditor>;
type Options = DeepReadonly<Record<string, unknown>>;
type Pattern = DeepReadonly<RegExp>;
type Outcome = Promise<ToolResult>;

/** Finds a registered tool by name. */
export const findTool = function findTool(editor: EditorView, name: string): Tool | undefined {
  return editor.tools.find((entry: DeepReadonly<Tool>): boolean => entry.name === name);
};

/** Executes a registered tool with the fake tool context. */
export const runTool = async function runTool(editor: EditorView, name: string, input: unknown): Outcome {
  const tool: Tool | undefined = findTool(editor, name);
  return renderedOf(await tool?.execute(input, makeToolContext()));
};

/** Executes a Node one-liner through the command tool. */
export const runNode = async function runNode(editor: EditorView, script: string): Outcome {
  return await runTool(
    editor,
    'command',
    { args: ['-e', script], command: 'node' },
  );
};

/** Waits for a background job to finish. */
export const waitJob = async function waitJob(editor: EditorView, jobId: string): Outcome {
  return await runTool(editor, 'job', {
    id: jobId,
    timeoutMs: magic5000,
    wait: true,
  });
};

/** Asserts that plugin setup rejects the provided options. */
export const expectSetupRejection = async function expectSetupRejection(
  root: string,
  options: Options,
  pattern: Pattern,
): Promise<void> {
  const harness = makePluginHarness(root, options);
  await expect(plugin.setup(setupContext(harness.context))).rejects.toThrow(pattern);
};

type OptionRejectionCheck = (
  root: string,
  option: string,
  values: DeepReadonly<Iterable<unknown>>,
  pattern: Pattern,
) => Promise<void>;

/** Asserts that plugin setup rejects each value for one option. */
export const expectOptionRejections: OptionRejectionCheck = async (
  root: string,
  option: string,
  values: DeepReadonly<Iterable<unknown>>,
  pattern: Pattern,
): Promise<void> => {
  await eachSequential(values, async (value: unknown): Promise<void> => {
    await expectSetupRejection(
      root,
      { [option]: value },
      pattern,
    );
  });
};

/** Builds command plugin options with a job directory. */
export const jobOptions: (
  root: string,
  dir: string,
  extra?: Options,
) => Record<string, unknown> = (
  root: string,
  dir: string,
  extra: Options = {},
): Record<string, unknown> => {
  const options: Record<string, unknown> = { commandPaths: [dir], jobDir: path.join(root, 'jobs') };
  return { ...options, ...extra };
};

/** Registers test cases. */
export const register = (cases: DeepReadonly<Iterable<TestCase>>): void => {
  for (const testCase of cases) {
    it(testCase.name, testCase.run);
  }
};
