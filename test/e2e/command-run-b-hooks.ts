import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  abortingStream,
  BASE_PROXY_ENV,
  waitForFile,
  withEnv,
} from './command-support-cli-fixture.js';
import {
  type CaseRun,
  commandSandbox,
  parsed,
  runCommand,
  type RunContext,
  runNode,
  runNodeWith,
} from './command-support-cli-runner.js';
import { jsonRecordOf, stringOf } from '../values.js';
import { runFreshNode, runFreshProbe } from './command-support-cli-fresh.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { FsError } from '../../src/core/errors.js';
import { NUMBER_130 } from '../../src/core/numbers.js';
import type { RunSpecResult } from '../helpers.js';

const runBList: readonly CaseRun[] = [
  async function runBHook0(): Promise<void> {
    const script = [
      'process.stdout.write(JSON.stringify({secret:process.env.FS_EXEC_TEST_CANARY??null,',
      'upper:process.env.HTTPS_PROXY??null,lower:process.env.https_proxy??null,',
      'npm:process.env.npm_config_proxy??null,home:process.env.HOME??null,',
      'path:process.env.PATH??null}))',
    ].join('');
    const result: RunSpecResult<unknown> = await withEnv(
      BASE_PROXY_ENV,
      async (): Promise<RunSpecResult<unknown>> => await runFreshNode(script),
    );
    const seen: Record<string, unknown> = jsonRecordOf(stringOf(parsed(result).stdout));
    const activeProxy: boolean = parsed(result).networkMode === 'proxy';
    expect(seen).toMatchObject({
      lower: activeProxy ? 'http://127.0.0.1:3128' : null,
      npm: null,
      secret: null,
      upper: activeProxy ? 'http://127.0.0.1:3128' : null,
    });
    expect(seen.home).toEqual(expect.any(String));
    expect(seen.path).toEqual(expect.any(String));
  },
  async function runBHook1({ sb }: RunContext): Promise<void> {
    await expect(runCommand(sb, { args: ['-rf', '.'], command: 'rm' })).rejects.toThrow('permission denied by test');
    await expect(runCommand(
      sb,
      { args: ['-e', ''], command: 'node' },
      { allowCommands: [] },
    )).rejects.toThrow(
      'permission denied by test',
    );
  },
  async function runBHook2({ sb }: RunContext): Promise<void> {
    await eachSequential([
      '/bin/node',
      'node -e x',
      'node;rm',
      '../node',
    ], async (command): Promise<void> => {
      await expect(runCommand(
        sb,
        { command },
        { allowCommands: [command] },
      )).rejects.toMatchObject({
        code: 'invalid',
      });
    });
  },
  async ({ root, sb }: RunContext): Promise<void> => {
    await fs.mkdir(path.join(root, 'sub'));
    expect(
      parsed(
        await runCommand(sb, {
          args: ['-e', 'process.stdout.write(process.cwd())'],
          command: 'node',
          cwd: 'sub',
        }),
      ).stdout,
    ).toMatch(/\/sub$/u);
    await fs.writeFile(path.join(root, 'file'), 'x');
    await expect(runNodeWith(
      sb,
      '',
      { cwd: 'file' },
    )).rejects.toMatchObject({ code: 'not-directory' });
  },
  async ({ root, sb }: RunContext): Promise<void> => {
    const controller = new AbortController();
    const marker = path.join(root, 'started');
    const watcher: Promise<void> = (async (): Promise<void> => {
      await waitForFile(marker);
      controller.abort();
    })();
    const script = `require("node:fs").writeFileSync(${JSON.stringify(marker)}, ""); setTimeout(() => {}, 10000)`;
    const result: RunSpecResult<unknown> = await (async (): Promise<RunSpecResult<unknown>> => {
      try {
        return await runNode(
          sb,
          script,
          { signal: controller.signal },
        );
      } finally {
        controller.abort();
        await watcher;
      }
    })();
    expect(parsed(result)).toMatchObject({ aborted: true, exitCode: NUMBER_130 });
    const aborted = new AbortController();
    aborted.abort();
    await expect(runNode(
      sb,
      '',
      { signal: aborted.signal },
    )).rejects.toMatchObject({ code: 'interrupted' });
  },
  async function runBHook3(): Promise<void> {
    await expect(
      runFreshProbe(
        'definitely-not-a-command',
        { allowCommands: ['definitely-not-a-command'] },
      ),
    ).rejects.toBeInstanceOf(FsError);
  },
  async function runBHook4(): Promise<void> {
    const controller = new AbortController();
    const stdin: AsyncGenerator<Buffer> = abortingStream(controller);
    await expect(
      runNodeWith(
        await commandSandbox(),
        '',
        {},
        { signal: controller.signal, stdin },
      ),
    ).rejects.toMatchObject({ code: 'interrupted' });
  },
];
export { runBList as runBHooks };
