import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  findTool,
  jobOptions,
  waitJob,
} from './plugin-support-tools.js';
import {
  jsonRecordOf,
  stringOf,
  withProperty,
} from '../values.js';
import {
  makeCommandPath,
  renderedOf,
  type Started,
  type TestCase,
  type Tool,
  type ToolResult,
  trackedRoot,
  withStarted,
  writeProbe,
} from './plugin-support-harness.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { makeToolContext } from '../helpers.js';
import { ZERO } from '../../src/core/numbers.js';

export interface BackgroundCase {
  body: string;
  check?: (result: DeepReadonly<ToolResult>) => void;
  envFile?: string;
  expected: Record<string, unknown>;
  extraOptions?: Record<string, unknown>;
  input?: Record<string, unknown>;
  name: string;
  prefix: string;
}

/** Executes a started background command case and checks its job result. */
const runJob = async function runJob(
  editor: DeepReadonly<Started['editor']>,
  testCase: DeepReadonly<BackgroundCase>,
): Promise<ToolResult> {
  const tool: Tool | undefined = findTool(editor, 'command');
  const started: ToolResult = renderedOf(
    await tool?.execute(
      {
        background: true,
        command: 'fs-command-probe',
        ...testCase.input,
      },
      makeToolContext(),
    ),
  );
  const payload: Record<string, unknown> = jsonRecordOf(started.content, 'background payload');
  const jobId: string = stringOf(payload.jobId, 'jobId');
  const waited: ToolResult = await waitJob(editor, jobId);
  expect(jsonRecordOf(waited.content)).toMatchObject(testCase.expected);
  testCase.check?.(waited);
  expect(waited.metadata).toMatchObject({ ok: true, state: 'completed' });
  return waited;
};

/** Runs one background command case through the command and job tools. */
const runBackgroundCase = async (root: string, testCase: DeepReadonly<BackgroundCase>): Promise<void> => {
  const dir: string = await makeCommandPath(testCase.prefix);
  await writeProbe(dir, testCase.body);
  if (typeof testCase.envFile === 'string') {
    await fs.writeFile(path.join(root, '.env'), testCase.envFile);
  }
  const run = async (editor: DeepReadonly<Started['editor']>): Promise<void> => {
    await runJob(editor, testCase);
  };
  const options: Record<string, unknown> = jobOptions(
    root,
    dir,
    testCase.extraOptions,
  );
  await withStarted(
    root,
    options,
    run,
  );
};

/** Converts a background command case into a test case. */
export const backgroundCase: (testCase: DeepReadonly<BackgroundCase>) => TestCase = testCase => {
  const run: () => Promise<void> = async () => {
    await runBackgroundCase(await trackedRoot(), testCase);
  };
  return { name: testCase.name, run };
};

const backgroundLine: Record<string, unknown> = { exitCode: ZERO, stdout: 'background' };
const perCallEnv: Record<string, string> = {
  ...withProperty('FS_BACKGROUND_KEEP', 'background-keep'),
  ...withProperty('FS_BACKGROUND_MARKER', 'background-env'),
};

export const BACKGROUND_CASES: readonly BackgroundCase[] = [
  {
    body: 'process.stdout.write(process.env.FS_BACKGROUND_FILE ?? "missing")',
    envFile: 'FS_BACKGROUND_FILE=file-env\n',
    expected: { exitCode: ZERO, stdout: 'file-env' },
    extraOptions: { commandEnvFiles: ['.env'] },
    name: 'passes env-file entries to a background command',
    prefix: 'fs-command-plugin-env-file-bg-',
  },
  {
    body: 'process.stdout.write("background")',
    expected: backgroundLine,
    name: 'resolves a background command from a configured command path',
    prefix: 'fs-command-plugin-',
  },
  {
    body: 'process.stdout.write(process.env.FS_BACKGROUND_MARKER ?? "missing")',
    expected: { ...{ exitCode: ZERO }, stdout: 'background-env' },
    extraOptions: { commandEnvVars: { ...withProperty('FS_BACKGROUND_MARKER', 'background-env') } },
    name: 'passes configured environment entries to a background command',
    prefix: 'fs-command-plugin-env-',
  },
  {
    body: [
      'process.stdout.write(JSON.stringify({ keep: process.env.FS_BACKGROUND_KEEP,',
      ' marker: process.env.FS_BACKGROUND_MARKER, only: process.env.FS_BACKGROUND_ONLY }))',
    ].join(''),
    check: (result: DeepReadonly<ToolResult>): void => {
      expect(JSON.stringify(result.metadata)).not.toContain('call-env');
    },
    expected: {
      exitCode: ZERO,
      stdout: JSON.stringify({
        keep: 'background-keep',
        marker: 'call-env',
        only: 'call-only',
      }),
    },
    extraOptions: { commandEnvVars: perCallEnv },
    input: {
      envVars: {
        ...withProperty('FS_BACKGROUND_MARKER', 'call-env'),
        ...withProperty('FS_BACKGROUND_ONLY', 'call-only'),
      },
    },
    name: 'passes per-call environment overlays to a background command',
    prefix: 'fs-command-plugin-env-call-',
  },
];
