import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  abortingStream,
  waitForFile,
  withEnv,
} from './command-support-cli-fixture.js';
import {
  type CaseRow,
  commandSandbox,
  parsed,
  register,
  runCommand,
  runNode,
  runNodeWith,
  runProbe,
} from './command-support-cli-runner.js';
import { jsonRecordOf, stringOf } from '../values.js';
import {
  namedKey118,
  namedKey128,
  namedKey43,
  namedKey54,
} from '../named-keys.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { FsError } from '../../src/core/errors.js';
import { magic130 } from '../magic-numbers.js';
import type { RunSpecResult } from '../helpers.js';

const ROWS: readonly CaseRow[] = [
  [
    'command',
    'does not forward caller proxy settings and lets procage own active proxy variables',
    async (): Promise<void> => {
      const script = [
        'process.stdout.write(JSON.stringify({secret:process.env.FS_EXEC_TEST_CANARY??null,',
        'upper:process.env.HTTPS_PROXY??null,lower:process.env.https_proxy??null,',
        'npm:process.env.npm_config_proxy??null,home:process.env.HOME??null,',
        'path:process.env.PATH??null}))',
      ].join('');
      const proxyEnv = Object.fromEntries([
        [namedKey43, 'must-not-reach-the-child'],
        [namedKey54, 'http://proxy.example:8443'],
        [namedKey118, 'http://proxy.example:8443'],
        [namedKey128, 'http://proxy.example:8443'],
      ]);
      const result: RunSpecResult<unknown> = await withEnv(
        proxyEnv,
        async (): Promise<RunSpecResult<unknown>> => await runNode(await commandSandbox(), script),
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
  ],
  [
    'command',
    'rejects commands the fs_command permission denies',
    async ({ sb }): Promise<void> => {
      await expect(runCommand(sb, { args: ['-rf', '.'], command: 'rm' })).rejects.toThrow('permission denied by test');
      await expect(runCommand(
        sb,
        { args: ['-e', ''], command: 'node' },
        { allowCommands: [] },
      )).rejects.toThrow(
        'permission denied by test',
      );
    },
  ],
  [
    'command',
    'rejects paths and shell syntax in the command name',
    async ({ sb }): Promise<void> => {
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
  ],
  [
    'command',
    'resolves cwd inside the sandbox',
    async ({ root, sb }): Promise<void> => {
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
  ],
  [
    'command',
    'aborts on the signal and refuses a pre-aborted signal',
    async ({ root, sb }): Promise<void> => {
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
      expect(parsed(result)).toMatchObject({ aborted: true, exitCode: magic130 });
      const aborted = new AbortController();
      aborted.abort();
      await expect(runNode(
        sb,
        '',
        { signal: aborted.signal },
      )).rejects.toMatchObject({ code: 'interrupted' });
    },
  ],
  [
    'command',
    'rejects a permitted command that does not exist',
    async (): Promise<void> => {
      await expect(
        runProbe(
          await commandSandbox(),
          'definitely-not-a-command',
          { allowCommands: ['definitely-not-a-command'] },
        ),
      ).rejects.toBeInstanceOf(FsError);
    },
  ],
  [
    'command',
    'aborts during setup before a relay or child starts',
    async (): Promise<void> => {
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
  ],
];

register(ROWS);
