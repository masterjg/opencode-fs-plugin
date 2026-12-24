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

export type JobTool = FakeEditor['tools'][number];

type JobInput = DeepReadonly<Record<string, unknown>>;
type EditorView = DeepReadonly<FakeEditor>;
type RuntimeView = DeepReadonly<JobRuntime>;
type EnvelopeView = DeepReadonly<JobEnvelope>;
interface JobStart { payload: Record<string, unknown>; result: JobEnvelope }

export interface JobEnvelope {
  content: string;
  metadata: Record<string, unknown>;
}

export interface JobRuntime {
  context: FakePluginContext;
  editor: FakeEditor;
  job: JobTool;
  root: string;
  setAssert: (assert: (request: PermissionAssertInput) => Promise<void>) => void;
}

const jobEnvelopeOf = (value: unknown): JobEnvelope => {
  const record: Record<string, unknown> = recordOf(value);
  return { content: stringOf(record.content, 'content'), metadata: recordOf(record.metadata, 'metadata') };
};

export const loadJobs = async (): Promise<JobRuntime> => {
  const root: string = await makeRoot('fs-jobs-plugin-');
  runtimeRoots().push(root);
  const harness: ReturnType<typeof makePluginHarness> = makePluginHarness(root, { jobDir: path.join(root, 'jobs') });
  const setAssert = (assert: (request: PermissionAssertInput) => Promise<void>): void => {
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

const missingTool = (name: string): never => {
  throw new Error(`missing tool: ${name}`);
};
const toolNamed = (editor: EditorView, name: string): JobTool => {
  const found: JobTool | undefined = editor.tools.find((entry: DeepReadonly<JobTool>): boolean => entry.name === name);
  return found ?? missingTool(name);
};

export const invoke = async (...args: readonly [DeepReadonly<JobTool>, JobInput]): Promise<JobEnvelope> => {
  const [tool, input] = args;
  const fake = makeToolContext();
  return jobEnvelopeOf(await tool.execute(input, fake));
};

export const jobPayload = (envelope: EnvelopeView): Record<string, unknown> => jsonRecordOf(envelope.content);

export const backgroundStart = async (
  ...args: readonly [
    EditorView,
    string,
    JobInput,
  ]
): Promise<JobStart> => {
  const [
    editor,
    name,
    input,
  ] = args;
  const spec: JobTool = toolNamed(editor, name);
  const result: JobEnvelope = await invoke(spec, { ...input, background: true });
  return { payload: jobPayload(result), result };
};

export const startMkdir = async (...args: readonly [RuntimeView, JobInput]): Promise<JobStart> => {
  const [runtime, input] = args;
  const start = await backgroundStart(
    runtime.editor,
    'mkdir',
    input,
  );
  expect(start.payload).toMatchObject({ state: 'running', tool: 'mkdir' });
  expect(start.result.metadata).toMatchObject({ ...{ background: true, jobId: start.payload.jobId }, ...{ ok: true } });
  const statusPath: string = stringOf(start.payload.statusPath, 'statusPath');
  const exists: boolean = await pathExists(statusPath);
  expect(exists).toBe(true);
  return start;
};

export const jobState = async function jobState(runtime: RuntimeView, input: JobInput): Promise<string> {
  const payload: Record<string, unknown> = jobPayload(await invoke(runtime.job, input));
  return stringOf(payload.state, 'state');
};
