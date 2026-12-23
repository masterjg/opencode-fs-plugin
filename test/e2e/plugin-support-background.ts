import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  findTool,
  jobOptions,
  waitJob,
} from './plugin-support-tools.js';
import { jsonRecordOf, stringOf } from '../values.js';
import {
  makeCommandPath,
  renderedOf,
  start,
  type Started,
  type TestCase,
  type Tool,
  type ToolResult,
  trackedRoot,
  writeProbe,
} from './plugin-support-harness.js';
import {
  namedKey34,
  namedKey35,
  namedKey36,
} from '../named-keys.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { magic0 } from '../magic-numbers.js';
import { makeToolContext } from '../helpers.js';
import { NO_VALUE } from '../../src/core/absent.js';

export interface BackgroundCase {
  body: string;
  check?: (result: DeepReadonly<ToolResult>) => void;
  envFile?: string;
  expected: Record<string, unknown>;
  input?: Record<string, unknown>;
  name: string;
  options: (root: string, dir: string) => Record<string, unknown>;
  prefix: string;
}

/**
 * Executes a started background command case and checks its job result.
 *
 * @param editor - Plugin editor holding the command and job tools.
 * @param testCase - Case definition.
 * @returns The waited tool result.
 */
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

/**
 * Runs one background command case through the command and job tools.
 *
 * @param root - Sandbox root.
 * @param testCase - Case definition.
 */
const runBackgroundCase = async function runBackgroundCase(
  root: string,
  testCase: DeepReadonly<BackgroundCase>,
): Promise<void> {
  const dir: string = await makeCommandPath(testCase.prefix);
  await writeProbe(dir, testCase.body);
  if (testCase.envFile !== NO_VALUE) {
    await fs.writeFile(path.join(root, '.env'), testCase.envFile);
  }
  const { editor, cleanup }: Started = await start(root, testCase.options(root, dir));
  try {
    await runJob(editor, testCase);
  } finally {
    await Promise.resolve(cleanup());
  }
};

/**
 * Converts a background command case into a test case.
 *
 * @param testCase - Case definition.
 * @returns The test case.
 */
export const backgroundCase = (testCase: DeepReadonly<BackgroundCase>): TestCase => ({
  name: testCase.name,
  run: async (): Promise<void> => {
    await runBackgroundCase(await trackedRoot(), testCase);
  },
});

export const BACKGROUND_CASES: readonly BackgroundCase[] = [
  {
    body: 'process.stdout.write(process.env.FS_BACKGROUND_FILE ?? "missing")',
    envFile: 'FS_BACKGROUND_FILE=file-env\n',
    expected: { exitCode: magic0, stdout: 'file-env' },
    name: 'passes env-file entries to a background command',
    options: (root: string, dir: string): Record<string, unknown> => jobOptions(
      root,
      dir,
      { commandEnvFiles: ['.env'] },
    ),
    prefix: 'fs-command-plugin-env-file-bg-',
  },
  {
    body: 'process.stdout.write("background")',
    expected: { exitCode: magic0, stdout: 'background' },
    name: 'resolves a background command from a configured command path',
    options: (root: string, dir: string): Record<string, unknown> => jobOptions(root, dir),
    prefix: 'fs-command-plugin-',
  },
  {
    body: 'process.stdout.write(process.env.FS_BACKGROUND_MARKER ?? "missing")',
    expected: { exitCode: magic0, stdout: 'background-env' },
    name: 'passes configured environment entries to a background command',
    options: (root: string, dir: string): Record<string, unknown> => jobOptions(
      root,
      dir,
      { commandEnvVars: { [namedKey35]: 'background-env' } },
    ),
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
      exitCode: magic0,
      stdout: JSON.stringify({
        keep: 'background-keep',
        marker: 'call-env',
        only: 'call-only',
      }),
    },
    input: {
      envVars: { [namedKey35]: 'call-env', [namedKey36]: 'call-only' },
    },
    name: 'passes per-call environment overlays to a background command',
    options: (root: string, dir: string): Record<string, unknown> => jobOptions(
      root,
      dir,
      {
        commandEnvVars: {
          [namedKey34]: 'background-keep',
          [namedKey35]: 'background-env',
        },
      },
    ),
    prefix: 'fs-command-plugin-env-call-',
  },
];
