import * as path from 'node:path';
import {
  type FakeEditor,
  type FakePluginContext,
  makePluginHarness,
  makeRoot,
  makeToolContext,
  pathExists,
} from '../helpers.js';
import {
  functionOf,
  jsonRecordOf,
  recordOf,
  stringOf,
} from '../values.js';
import {
  runtimeCleanups,
  runtimeRoots,
} from '../setup-runtime.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import plugin from '../../src/index.js';

/** One tool registered by the fake editor. */
export type JobTool = FakeEditor['tools'][number];

/** The rendered envelope returned by every tool. */
export interface JobEnvelope {
  content: string;
  metadata: Record<string, unknown>;
}

/** A plugin loaded with a ready job tool. */
export interface JobRuntime {
  context: FakePluginContext;
  editor: FakeEditor;
  job: JobTool;
  root: string;
  setAssert: (assert: (request: PermissionAssertInput) => Promise<void>) => void;
}

/**
 * Copies a fake tool return into a job envelope.
 *
 * @param value - Raw tool return.
 * @returns The rendered job envelope.
 */
const jobEnvelopeOf = function jobEnvelopeOf(value: unknown): JobEnvelope {
  const record: Record<string, unknown> = recordOf(value);
  return { content: stringOf(record.content, 'content'), metadata: recordOf(record.metadata, 'metadata') };
};

/**
 * Loads the plugin and starts it against a fresh sandbox root,
 * then returns its registered fs.job tool.
 *
 * @returns The loaded plugin runtime.
 */
export const loadJobs = async function loadJobs(): Promise<JobRuntime> {
  const root: string = await makeRoot('fs-jobs-plugin-');
  runtimeRoots().push(root);
  const harness: ReturnType<typeof makePluginHarness> = makePluginHarness(root, { jobDir: path.join(root, 'jobs') });
  const setAssert = function setAssert(assert: (request: PermissionAssertInput) => Promise<void>): void {
    harness.context.permission.assert = assert;
  };
  const rawSetup: unknown = await Reflect.apply(
    plugin.setup,
    plugin,
    [harness.context],
  );
  const cleanup = functionOf(rawSetup);
  runtimeCleanups().push((): void => {
    cleanup();
  });
  const job: JobTool | undefined = harness.editor.tools.find(
    (entry: DeepReadonly<JobTool>): boolean => entry.name === 'job',
  );
  if (job === NO_VALUE) {
    throw new Error('missing tool: job');
  }
  return {
    context: harness.context,
    editor: harness.editor,
    job,
    root,
    setAssert,
  };
};

/**
 * Resolves one tool by its registered name.
 *
 * @param editor - Editor holding the registered tools.
 * @param name - Registered tool name.
 * @returns The tool with that name.
 */
export const toolNamed = function toolNamed(editor: DeepReadonly<FakeEditor>, name: string): JobTool {
  const hit: JobTool | undefined = editor.tools.find((entry: DeepReadonly<JobTool>): boolean => entry.name === name);
  if (hit === NO_VALUE) {
    throw new Error(`missing tool: ${name}`);
  }
  return hit;
};

/**
 * Invokes a tool with a fake tool context.
 *
 * @param tool - Tool to invoke.
 * @param input - Raw tool input.
 * @returns The rendered envelope.
 */
export const invoke = async function invoke(
  tool: DeepReadonly<JobTool>,
  input: DeepReadonly<Record<string, unknown>>,
): Promise<JobEnvelope> {
  const fake = makeToolContext();
  return jobEnvelopeOf(await tool.execute(input, fake));
};

/**
 * Reads the JSON payload of a rendered job response.
 *
 * @param envelope - Rendered job envelope.
 * @returns The parsed payload.
 */
export const jobPayload = function jobPayload(envelope: DeepReadonly<JobEnvelope>): Record<string, unknown> {
  return jsonRecordOf(envelope.content);
};

/**
 * Starts a tool in the background and parses its start payload.
 *
 * @param editor - Editor holding the registered tools.
 * @param name - Background tool name.
 * @param input - Raw tool input.
 * @returns The envelope and parsed start payload.
 */
export const backgroundStart = async function backgroundStart(
  editor: DeepReadonly<FakeEditor>,
  name: string,
  input: DeepReadonly<Record<string, unknown>>,
): Promise<{ payload: Record<string, unknown>; result: JobEnvelope }> {
  const spec: JobTool = toolNamed(editor, name);
  const result: JobEnvelope = await invoke(spec, { ...input, background: true });
  return { payload: jobPayload(result), result };
};

/**
 * Starts a background mkdir and checks its start payload.
 *
 * @param runtime - Plugin runtime.
 * @param input - Raw tool input.
 * @returns The envelope and parsed start payload.
 */
export const startMkdir = async function startMkdir(
  runtime: DeepReadonly<JobRuntime>,
  input: DeepReadonly<Record<string, unknown>>,
): Promise<{ payload: Record<string, unknown>; result: JobEnvelope }> {
  const start = await backgroundStart(
    runtime.editor,
    'mkdir',
    input,
  );
  expect(start.payload).toMatchObject({ state: 'running', tool: 'mkdir' });
  expect(start.result.metadata).toMatchObject({
    background: true,
    jobId: start.payload.jobId,
    ok: true,
  });
  expect(await pathExists(stringOf(start.payload.statusPath, 'statusPath'))).toBe(true);
  return start;
};

/**
 * Reads the current state of one job request.
 *
 * @param runtime - Plugin runtime.
 * @param input - Raw job tool input.
 * @returns The reported state.
 */
export const jobState = async function jobState(
  runtime: DeepReadonly<JobRuntime>,
  input: DeepReadonly<Record<string, unknown>>,
): Promise<string> {
  return stringOf(jobPayload(await invoke(runtime.job, input)).state, 'state');
};
