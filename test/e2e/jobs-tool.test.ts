import * as path from 'node:path';
import {
  arrayOf,
  functionOf,
  jsonRecordOf,
  recordOf,
  stringOf,
} from '../values.js';
import {
  describe,
  expect,
  it,
  type Mock,
  vi,
} from 'vitest';
import {
  type FakeEditor,
  type FakePluginContext,
  makePluginHarness,
  makeRoot,
  makeToolContext,
  pathExists,
} from '../helpers.js';
import { JobManager, type JobStatus } from '../../src/core/jobs.js';
import {
  magic0,
  magic1,
  magic1000,
} from '../magic-numbers.js';
import { runtimeCleanups, runtimeRoots } from '../setup-runtime.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import plugin from '../../src/index.js';

/** One tool registered by the fake editor. */
type JobTool = FakeEditor['tools'][number];

/** The rendered envelope returned by every tool. */
interface JobEnvelope {
  content: string;
  metadata: Record<string, unknown>;
}

/** A plugin loaded with a ready job tool. */
interface JobRuntime {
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
const loadJobs = async function loadJobs(): Promise<JobRuntime> {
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
const toolNamed = function toolNamed(editor: DeepReadonly<FakeEditor>, name: string): JobTool {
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
const invoke = async function invoke(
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
const jobPayload = function jobPayload(envelope: DeepReadonly<JobEnvelope>): Record<string, unknown> {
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
const backgroundStart = async function backgroundStart(
  editor: DeepReadonly<FakeEditor>,
  name: string,
  input: DeepReadonly<Record<string, unknown>>,
): Promise<{ payload: Record<string, unknown>; result: JobEnvelope }> {
  const spec: JobTool = toolNamed(editor, name);
  const result: JobEnvelope = await invoke(spec, { ...input, background: true });
  return { payload: jobPayload(result), result };
};

/**
 * Registers one background-jobs case as a vitest test.
 *
 * @param name - Case name.
 * @param run - Case body.
 */
const registerCase = function registerCase([name, run]: readonly [
  name: string,
  run: (runtime: DeepReadonly<JobRuntime>) => Promise<void>,
]): void {
  it(name, async (): Promise<void> => {
    await run(await loadJobs());
  });
};

const JOB_CASES: readonly (readonly [name: string, run: (runtime: DeepReadonly<JobRuntime>) => Promise<void>])[] = [
  [
    'exposes background on every tool and registers fs.job',
    async ({ editor, job }: DeepReadonly<JobRuntime>): Promise<void> => {
      await Promise.resolve();
      const others: JobTool[] = editor.tools.filter((entry: DeepReadonly<JobTool>): boolean => entry.name !== 'job');
      for (const spec of others) {
        const properties: Record<string, unknown> = recordOf(recordOf(spec.input, 'input').properties, 'properties');
        expect(properties.background).toBeDefined();
      }
      expect(job.options).toMatchObject({ namespace: 'fs', permission: 'fs_job' });
    },
  ],
  [
    'returns immediately, then waits for the job and returns its result',
    async ({
      root,
      editor,
      job,
    }: DeepReadonly<JobRuntime>): Promise<void> => {
      const start = await backgroundStart(
        editor,
        'mkdir',
        { path: 'background', verbose: true },
      );
      expect(start.payload).toMatchObject({ state: 'running', tool: 'mkdir' });
      const metadata: Record<string, unknown> = start.result.metadata;
      expect(metadata).toMatchObject({
        background: true,
        jobId: start.payload.jobId,
        ok: true,
      });
      expect(await pathExists(stringOf(start.payload.statusPath, 'statusPath'))).toBe(true);
      const waited: JobEnvelope = await invoke(job, { id: start.payload.jobId, wait: true });
      expect(waited.content).toContain('Directory created');
      expect(waited.metadata).toMatchObject({
        jobId: start.payload.jobId,
        ok: true,
        state: 'completed',
        timedOut: false,
      });
      expect(await pathExists(path.join(root, 'background'))).toBe(true);
      expect(stringOf(jobPayload(await invoke(job, { id: start.payload.jobId })).state, 'state')).toBe('completed');
      const listed: Record<string, unknown> = jobPayload(await invoke(job, { list: true }));
      const ids: unknown[] = arrayOf(listed.jobs, 'jobs').map((entry: unknown): unknown => recordOf(entry, 'job').id);
      expect(ids).toContain(start.payload.jobId);
      expect(stringOf(jobPayload(await invoke(job, { cancel: true, id: start.payload.jobId })).state, 'state')).toBe(
        'completed',
      );
    },
  ],
  [
    'times out, reports running state, and cancels a blocked job',
    async ({
      editor,
      job,
      setAssert,
    }: DeepReadonly<JobRuntime>): Promise<void> => {
      let release!: () => void;
      const asserted: Promise<void> = new Promise<void>(
        (resolve: (value: DeepReadonly<void | PromiseLike<void>>) => void): void => {
          setAssert(
            async (): Promise<void> =>
              await new Promise<void>((done: (value: DeepReadonly<void | PromiseLike<void>>) => void): void => {
                release = done;
                resolve();
              }),
          );
        },
      );
      const start = await backgroundStart(
        editor,
        'mkdir',
        { path: 'blocked' },
      );
      await asserted;
      const timed: Record<string, unknown> = jobPayload(
        await invoke(job, {
          id: start.payload.jobId,
          timeoutMs: magic1,
          wait: true,
        }),
      );
      expect(timed).toMatchObject({ state: 'running', timedOut: true });
      expect(stringOf(jobPayload(await invoke(job, { id: start.payload.jobId })).state, 'state')).toBe('running');
      expect(stringOf(jobPayload(await invoke(job, { cancel: true, id: start.payload.jobId })).state, 'state')).toBe(
        'running',
      );
      release();
      const waited: JobEnvelope = await invoke(job, {
        id: start.payload.jobId,
        timeoutMs: magic1000,
        wait: true,
      });
      expect(waited.metadata).toMatchObject({ ok: false, state: 'cancelled' });
    },
  ],
  [
    'returns a failed job status when the background tool fails',
    async ({ editor, job }: DeepReadonly<JobRuntime>): Promise<void> => {
      const { payload } = await backgroundStart(
        editor,
        'mkdir',
        { path: 'missing/child' },
      );
      const waited: JobEnvelope = await invoke(job, {
        id: payload.jobId,
        timeoutMs: magic1000,
        wait: true,
      });
      const failed: Record<string, unknown> = jobPayload(waited);
      expect(stringOf(failed.state, 'state')).toBe('failed');
      expect(failed.error).toBeTruthy();
      expect(waited.metadata).toMatchObject({ ok: false, state: 'failed' });
    },
  ],
  [
    'propagates non-FsError job control failures',
    async ({ job }: DeepReadonly<JobRuntime>): Promise<void> => {
      const spy: Mock<(id: string, owner?: string) => JobStatus> = vi
        .spyOn(JobManager.prototype, 'status')
        .mockImplementation((): never => {
          throw new Error('boom');
        });
      await expect(job.execute({ id: 'job_x' }, makeToolContext())).rejects.toThrow('boom');
      spy.mockRestore();
    },
  ],
  [
    'rejects invalid job requests',
    async ({ job }: DeepReadonly<JobRuntime>): Promise<void> => {
      const invalid: Record<string, unknown>[] = [
        {},
        { id: 'job_missing' },
        { id: 'job_x', list: true },
        {
          cancel: true,
          id: 'job_x',
          wait: true,
        },
        { id: 'job_x', timeoutMs: magic0 },
      ];
      await eachSequential(invalid, async (input): Promise<void> => {
        expect((await invoke(job, input)).content).toMatch(/^ERROR:/u);
      });
    },
  ],
];

describe('background fs jobs', (): void => {
  JOB_CASES.forEach(registerCase);
});
