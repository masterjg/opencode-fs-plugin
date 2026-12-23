import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseRow,
  commandCase,
  commandSandbox,
  parsed,
  register,
  runCommand,
  runProbe,
} from './command-support-cli-runner.js';
import { magic0, magic0o755 } from '../magic-numbers.js';
import {
  makeCommandPath,
  resolvePaths,
  writeFileAt,
} from './command-support-cli-fixture.js';
import { expect } from 'vitest';
import { resolveExecutable } from '../../src/tools/command.js';

const twoPaths = async (firstPrefix: string, secondPrefix: string): Promise<readonly [string, string]> => [
  await makeCommandPath(firstPrefix),
  await makeCommandPath(secondPrefix),
];

const ROWS: readonly CaseRow[] = [
  commandCase('command paths', 'deduplicates canonical paths without reordering', async ({ root }): Promise<void> => {
    const [first, second] = await twoPaths('fs-command-order-first-', 'fs-command-order-second-');
    const link = path.join(root, 'link');
    await fs.symlink(first, link);
    await expect(resolvePaths(root, [
      second,
      link,
      first,
      second,
    ])).resolves.toEqual([second, first]);
  }),
  commandCase(
    'command paths',
    'executes a configured-path symlink to an outside executable',
    async (): Promise<void> => {
      const dir = await makeCommandPath('fs-command-symlink-');
      await fs.symlink(process.execPath, path.join(dir, 'fs-command-link'));
      const result = await runCommand(
        await commandSandbox(),
        {
          args: ['-e', 'process.stdout.write("linked")'],
          command: 'fs-command-link',
        },
        { allowCommands: ['fs-command-link'], commandPaths: [dir] },
      );
      expect(parsed(result)).toMatchObject({
        exitCode: magic0,
        sandboxBlocked: false,
        stdout: 'linked',
      });
    },
  ),
  commandCase('command paths', 'executes a symlink target outside the configured entry', async (): Promise<void> => {
    const dir = await makeCommandPath('fs-command-symlink-');
    const target = path.join(await makeCommandPath('fs-command-target-'), 'true-binary');
    await fs.copyFile('/usr/bin/true', target);
    await fs.chmod(target, magic0o755);
    await fs.symlink(target, path.join(dir, 'fs-command-link'));
    const result = await runProbe(await commandSandbox(), 'fs-command-link', {
      allowCommands: ['fs-command-link'],
      commandPaths: [dir],
    });
    expect(parsed(result)).toMatchObject({ exitCode: magic0, sandboxBlocked: false });
  }),
  commandCase(
    'command paths',
    'resolves only executable files from configured paths in order',
    async (): Promise<void> => {
      const [dir, empty] = await twoPaths('fs-command-resolve-', 'fs-command-empty-');
      const probe = await writeFileAt(
        path.join(dir, 'fs-command-probe'),
        'process.stdout.write("x")',
        true,
      );
      await fs.writeFile(path.join(empty, 'fs-command-plain'), 'not executable');
      await expect(resolveExecutable('fs-command-probe', [empty, dir])).resolves.toEqual({ path: probe, real: probe });
      await expect(resolveExecutable('fs-command-plain', [empty])).rejects.toMatchObject({ code: 'not-found' });
    },
  ),
  commandCase(
    'command paths',
    'skips a directory named like the command and finds the later executable',
    async (): Promise<void> => {
      const [first, second] = await twoPaths('fs-command-shadow-first-', 'fs-command-shadow-second-');
      await fs.mkdir(path.join(first, 'fs-command-probe'));
      const probe = await writeFileAt(
        path.join(second, 'fs-command-probe'),
        'process.stdout.write("later")',
        true,
      );
      await expect(resolveExecutable('fs-command-probe', [first, second])).resolves.toEqual({
        path: probe,
        real: probe,
      });
      const result = await runProbe(await commandSandbox(), 'fs-command-probe', {
        allowCommands: ['fs-command-probe'],
        commandPaths: [first, second],
      });
      expect(parsed(result).stdout).toBe('later');
    },
  ),
  commandCase(
    'command paths',
    'rejects a config symlink that resolves into the project root',
    async ({ root }): Promise<void> => {
      const outside = await makeCommandPath('fs-command-project-link-');
      await fs.mkdir(path.join(root, 'sub'));
      const projectLink = path.join(outside, 'project-link');
      const subLink = path.join(outside, 'sub-link');
      await fs.symlink(root, projectLink);
      await fs.symlink(path.join(root, 'sub'), subLink);
      await expect(resolvePaths(root, [projectLink])).rejects.toThrow(/project root or inside/u);
      await expect(resolvePaths(root, [subLink])).rejects.toThrow(/project root or inside/u);
    },
  ),
];

register(ROWS);
