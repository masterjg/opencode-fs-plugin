import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  makeCommandPath,
  type TestCase,
  testCase,
  type ToolResult,
  trackedRoot,
  withStarted,
  writeProbe,
} from './plugin-support-harness.js';
import {
  runNode,
  runTool,
} from './plugin-support-tools.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import { pathExists } from '../helpers.js';

type Options = Readonly<Record<string, unknown>>;

const runEnvFileCase = async function runEnvFileCase(): Promise<void> {
  const root: string = await trackedRoot();
  const dir: string = await makeCommandPath('fs-command-plugin-env-file-');
  await writeProbe(dir, 'process.stdout.write(process.env.FS_RELATIVE_ENV ?? "missing")');
  await fs.writeFile(path.join(root, '.env'), 'FS_RELATIVE_ENV=relative-ok\n');
  const options: Options = { commandEnvFiles: ['.env'], commandPaths: [dir] };
  await withStarted(root, options, async (toolEditor): Promise<void> => {
    const result: ToolResult = await runTool(
      toolEditor,
      'command',
      { command: 'fs-command-probe' },
    );
    expect(JSON.parse(result.content)).toMatchObject({ exitCode: mv('magic0'), stdout: 'relative-ok' });
  });
};

const ENV_FILE_NAME: string = '.env';
type EnvCaseRunner = () => Promise<void>;

const runMissingEnvCase: EnvCaseRunner = async () => {
  const root: string = await trackedRoot();
  const marker: string = path.join(root, 'spawned-missing-env');
  await fs.writeFile(path.join(root, ENV_FILE_NAME), 'FS_PRESENT=1\n');
  const missingFiles: readonly string[] = [...['.env', 'missing.env'], 'missing.env'];
  const options: Options = { commandEnvFiles: missingFiles };
  await withStarted(root, options, async (toolEditor): Promise<void> => {
    const script: string = `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "ran")`;
    const result: ToolResult = await runNode(toolEditor, script);
    expect(result.content).toMatch(/^ERROR: commandEnvFiles\[1\] \(".*missing\.env"\)/u);
    expect(result.metadata).toMatchObject({ code: 'not-found', ok: false });
    expect(await pathExists(marker)).toBe(false);
  });
};

const envFileCase = testCase('resolves a relative commandEnvFiles path against the project root', runEnvFileCase);
const missingTitle: string = 'fails a command per call, before spawn, when a configured env file is missing';
const missingEnvCase = testCase(missingTitle, runMissingEnvCase);

export const EXTRA_REGISTRATION_CASES: readonly TestCase[] = [envFileCase, missingEnvCase];
