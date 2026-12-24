import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseRun,
  commandSandbox,
  parsed,
  runCommand,
  type RunContext,
} from './command-support-cli-runner.js';
import {
  makeCommandPath,
  resolvePaths,
  writeProbeFile,
} from './command-support-cli-fixture.js';
import { expect } from 'vitest';
import { OCTAL_755 } from '../../src/core/numbers-base.js';
import { probeResult } from './command-support-cli-fresh.js';
import { resolveExecutable } from '../../src/tools/command.js';
import { ZERO } from '../../src/core/numbers.js';

const twoPaths = async (firstPrefix: string, secondPrefix: string): Promise<readonly [string, string]> => [
  await makeCommandPath(firstPrefix),
  await makeCommandPath(secondPrefix),
];

export const pathBHooks = [
  async ({ root }: RunContext): Promise<void> => {
    const [first, second] = await twoPaths('fs-command-order-first-', 'fs-command-order-second-');
    const link = path.join(root, 'link');
    await fs.symlink(first, link);
    await expect(resolvePaths(root, [
      second,
      link,
      first,
      second,
    ])).resolves.toEqual([second, first]);
  },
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
      exitCode: ZERO,
      sandboxBlocked: false,
      stdout: 'linked',
    });
  },
  async (): Promise<void> => {
    const dir = await makeCommandPath('fs-command-symlink-');
    const target = path.join(await makeCommandPath('fs-command-target-'), 'true-binary');
    await fs.copyFile('/usr/bin/true', target);
    await fs.chmod(target, OCTAL_755);
    await fs.symlink(target, path.join(dir, 'fs-command-link'));
    const result = await probeResult('fs-command-link', [dir]);
    expect(result).toMatchObject({ exitCode: ZERO, sandboxBlocked: false });
  },
  async (): Promise<void> => {
    const [dir, empty] = await twoPaths('fs-command-resolve-', 'fs-command-empty-');
    const probe = await writeProbeFile(dir, 'process.stdout.write("x")');
    await fs.writeFile(path.join(empty, 'fs-command-plain'), 'not executable');
    await expect(resolveExecutable('fs-command-probe', [empty, dir])).resolves.toEqual({ path: probe, real: probe });
    await expect(resolveExecutable('fs-command-plain', [empty])).rejects.toMatchObject({ code: 'not-found' });
  },
  async (): Promise<void> => {
    const [first, second] = await twoPaths('fs-command-shadow-first-', 'fs-command-shadow-second-');
    await fs.mkdir(path.join(first, 'fs-command-probe'));
    const probe = await writeProbeFile(second, 'process.stdout.write("later")');
    await expect(resolveExecutable('fs-command-probe', [first, second])).resolves.toEqual({
      path: probe,
      real: probe,
    });
    expect((await probeResult('fs-command-probe', [first, second])).stdout).toBe('later');
  },
  async ({ root }: RunContext): Promise<void> => {
    const outside = await makeCommandPath('fs-command-project-link-');
    await fs.mkdir(path.join(root, 'sub'));
    const projectLink = path.join(outside, 'project-link');
    const subLink = path.join(outside, 'sub-link');
    await fs.symlink(root, projectLink);
    await fs.symlink(path.join(root, 'sub'), subLink);
    await expect(resolvePaths(root, [projectLink])).rejects.toThrow(/project root or inside/u);
    await expect(resolvePaths(root, [subLink])).rejects.toThrow(/project root or inside/u);
  },
] satisfies readonly CaseRun[];
