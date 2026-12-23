import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  commandCase,
  commandSandbox,
  parsed,
  register,
  runCommand,
  runNode,
  runPipe,
  runProbe,
} from './command-support-cli-runner.js';
import {
  makeCommandPath,
  resolvePaths,
  withEnv,
  writeFileAt,
} from './command-support-cli-fixture.js';
import { namedKey44, namedKey58 } from '../named-keys.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { magic42 } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { runtimeEnv } from '../setup-runtime.js';
import { stringOf } from '../values.js';

const probeDir = async (prefix: string, body: string): Promise<string> => {
  const dir = await makeCommandPath(prefix);
  await writeFileAt(
    path.join(dir, 'fs-command-probe'),
    body,
    true,
  );
  return dir;
};

const writeProbe = async (dir: string, body: string): Promise<void> => {
  await writeFileAt(
    path.join(dir, 'fs-command-probe'),
    body,
    true,
  );
};

const pathOrderTest = async (): Promise<void> => {
  const first = await makeCommandPath('fs-command-first-');
  const second = await makeCommandPath('fs-command-second-');
  await writeProbe(first, 'process.stdout.write("first")');
  await writeProbe(second, 'process.stdout.write("second")');
  const sb = await commandSandbox();
  await withEnv({ [namedKey58]: second }, async (): Promise<void> => {
    expect(
      parsed(
        await runProbe(sb, 'fs-command-probe', {
          allowCommands: ['fs-command-probe'],
          commandPaths: [first, second],
        }),
      ).stdout,
    ).toBe('first');
    expect(
      parsed(
        await runProbe(sb, 'fs-command-probe', {
          allowCommands: ['fs-command-probe'],
          commandPaths: [second, first],
        }),
      ).stdout,
    ).toBe('second');
  });
};

const ROWS = [
  commandCase(
    'command paths',
    'prepends configured paths to the child PATH and keeps the host PATH after them',
    async (): Promise<void> => {
      const extra = await makeCommandPath('fs-command-path-');
      const result = await runNode(await commandSandbox(), "process.stdout.write(process.env.PATH??'')", {
        commandPaths: [extra],
      });
      const seen: string = stringOf(parsed(result).stdout);
      expect(seen.startsWith(`${extra}${path.delimiter}`)).toBe(true);
      expect(seen.endsWith(runtimeEnv().PATH ?? '')).toBe(true);
    },
  ),
  commandCase(
    'command paths',
    'resolves a command from a configured path before the host PATH',
    async (): Promise<void> => {
      await pathOrderTest();
    },
  ),
  commandCase('command paths', 'uses a configured path in a pipe stage', async (): Promise<void> => {
    const dir = await probeDir('fs-command-pipe-', 'process.stdout.write("piped")');
    const result = await runPipe(
      await commandSandbox(),
      {
        stages: [{ args: { command: 'fs-command-probe' }, tool: 'command' }, { tool: 'cat' }],
      },
      { allowCommands: ['fs-command-probe'], commandPaths: [dir] },
    );
    expect(result.result.stdout.toString()).toBe('piped');
  }),
  commandCase(
    'command paths',
    'uses only the configured paths for the child PATH when PATH is unset or empty',
    async (): Promise<void> => {
      const dir = await probeDir('fs-command-nopath-', 'process.stdout.write(process.env.PATH??"")');
      const sb = await commandSandbox();
      await eachSequential([NO_VALUE, ''], async (value): Promise<void> => {
        await withEnv({ [namedKey58]: value }, async (): Promise<void> => {
          const result = await runProbe(sb, 'fs-command-probe', {
            allowCommands: ['fs-command-probe'],
            commandPaths: [dir],
          });
          expect(parsed(result).stdout).toBe(result.commandPaths.join(path.delimiter));
        });
      });
    },
  ),
  commandCase('command paths', 'does not add executable names to the fs_command allowlist', async (): Promise<void> => {
    await expect(
      runProbe(await commandSandbox(), 'fs-command-probe', {
        allowCommands: [],
        commandPaths: [await probeDir('fs-command-deny-', 'process.stdout.write("ran")')],
      }),
    ).rejects.toThrow('permission denied by test');
  }),
  commandCase('command paths', 'rejects config-only fields in the tool input', async ({ sb }): Promise<void> => {
    await eachSequential(
      [
        { commandPaths: ['/tmp'] },
        { commandEnvFiles: ['.env'] },
        { commandEnvVars: { [namedKey44]: 'x' } },
      ],
      async (extra): Promise<void> => {
        await expect(runCommand(sb, { command: 'node', ...extra })).rejects.toMatchObject({ code: 'invalid' });
      },
    );
  }),
  commandCase(
    'command paths',
    'validates and canonicalizes the commandPaths option',
    async ({ root }): Promise<void> => {
      await fs.mkdir(path.join(root, 'sub'));
      await fs.writeFile(path.join(root, 'file'), 'x');
      const outside = await makeCommandPath('fs-command-outside-');
      await fs.symlink(outside, path.join(root, 'outlink'));
      await expect(resolvePaths(root, NO_VALUE)).resolves.toEqual([]);
      await expect(resolvePaths(root, [])).resolves.toEqual([]);
      await eachSequential([
        'nope',
        [magic42],
        [''],
        ['relative/bin'],
        ['/'],
      ], async (value): Promise<void> => {
        await expect(resolvePaths(root, value)).rejects.toMatchObject({ code: 'invalid' });
      });
      await expect(resolvePaths(root, ['a\0b'])).rejects.toThrow(/NUL/u);
      await expect(resolvePaths(root, ['/definitely/not/here'])).rejects.toMatchObject({ code: 'not-found' });
      await expect(resolvePaths(root, [path.join(root, 'file')])).rejects.toMatchObject({ code: 'not-directory' });
      await expect(resolvePaths(root, [root])).rejects.toThrow(/project root or inside/u);
      await expect(resolvePaths(root, [path.join(root, 'sub')])).rejects.toThrow(/project root or inside/u);
      await expect(resolvePaths('/', ['/'])).rejects.toThrow(/filesystem root/u);
      await expect(resolvePaths('/', ['/usr'])).rejects.toThrow(/project root or inside/u);
      await expect(resolvePaths('/', ['/tmp'])).rejects.toThrow(/project root or inside/u);
      await expect(resolvePaths(root, [
        outside,
        path.join(root, 'outlink'),
        outside,
      ])).resolves.toEqual([outside]);
    },
  ),
  commandCase(
    'command paths',
    "reports the first configured entry's error in configured order",
    async ({ root }): Promise<void> => {
      await expect(resolvePaths(root, ['/definitely/not/here', 'relative'])).rejects.toMatchObject({
        code: 'not-found',
      });
      await expect(resolvePaths(root, ['relative', '/definitely/not/here'])).rejects.toMatchObject({ code: 'invalid' });
    },
  ),
  commandCase(
    'command paths',
    'reports a non-missing realpath failure as an access error',
    async ({ root }): Promise<void> => {
      await fs.symlink('loop', path.join(root, 'loop'));
      await expect(resolvePaths(root, [path.join(root, 'loop')])).rejects.toMatchObject({ code: 'access' });
    },
  ),
];

register(ROWS);
