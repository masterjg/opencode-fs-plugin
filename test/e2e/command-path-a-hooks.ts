import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseRun,
  commandSandbox,
  parsed,
  runCommand,
  type RunContext,
  runProbe,
} from './command-support-cli-runner.js';
import {
  makeCommandPath,
  probeStdout,
  resolvePaths,
  withEnv,
  writeProbeFile,
} from './command-support-cli-fixture.js';
import { namedKey44, namedKey58 } from '../named-keys.js';
import {
  runFreshNode,
  runFreshPipe,
  runFreshProbe,
} from './command-support-cli-fresh.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { runtimeEnv } from '../setup-runtime.js';
import { stringOf } from '../values.js';
const probeDir = async (prefix: string, body: string): Promise<string> => {
  const dir = await makeCommandPath(prefix);
  await writeProbeFile(dir, body);
  return dir;
};

const pathOrderTest = async (): Promise<void> => {
  const first = await makeCommandPath('fs-command-first-');
  const second = await makeCommandPath('fs-command-second-');
  await writeProbeFile(first, 'process.stdout.write("first")');
  await writeProbeFile(second, 'process.stdout.write("second")');
  const sb = await commandSandbox();
  await withEnv({ [namedKey58]: second }, async (): Promise<void> => {
    expect(await probeStdout(sb, [first, second])).toBe('first');
    expect(await probeStdout(sb, [second, first])).toBe('second');
  });
};

const pathAList: CaseRun[] = [
  async (): Promise<void> => {
    const extra = await makeCommandPath('fs-command-path-');
    const result = await runFreshNode("process.stdout.write(process.env.PATH??'')", {
      commandPaths: [extra],
    });
    const seen: string = stringOf(parsed(result).stdout);
    expect(seen.startsWith(`${extra}${path.delimiter}`)).toBe(true);
    expect(seen.endsWith(runtimeEnv().PATH ?? '')).toBe(true);
  },
  async (): Promise<void> => await pathOrderTest(),
  async (): Promise<void> => {
    const result = await runFreshPipe(
      { stages: [{ args: { command: 'fs-command-probe' }, tool: 'command' }, { tool: 'cat' }] },
      {
        allowCommands: ['fs-command-probe'],
        commandPaths: [await probeDir('fs-command-pipe-', 'process.stdout.write("piped")')],
      },
    );
    expect(result.result.stdout.toString()).toBe('piped');
  },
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
  async (): Promise<void> => {
    const run = runFreshProbe('fs-command-probe', {
      allowCommands: [],
      commandPaths: [await probeDir('fs-command-deny-', 'process.stdout.write("ran")')],
    });
    await expect(run).rejects.toThrow('permission denied by test');
  },
  async ({ sb }: RunContext): Promise<void> => {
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
  },
  async ({ root }: RunContext): Promise<void> => {
    await fs.mkdir(path.join(root, 'sub'));
    await fs.writeFile(path.join(root, 'file'), 'x');
    const outside = await makeCommandPath('fs-command-outside-');
    await fs.symlink(outside, path.join(root, 'outlink'));
    await expect(resolvePaths(root, NO_VALUE)).resolves.toEqual([]);
    await expect(resolvePaths(root, [])).resolves.toEqual([]);
    await eachSequential([
      'nope',
      [mv('magic42')],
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
  async ({ root }: RunContext): Promise<void> => {
    await expect(resolvePaths(root, ['/definitely/not/here', 'relative'])).rejects.toMatchObject({
      code: 'not-found',
    });
    await expect(resolvePaths(root, ['relative', '/definitely/not/here'])).rejects.toMatchObject({ code: 'invalid' });
  },
  async ({ root }: RunContext): Promise<void> => {
    await fs.symlink('loop', path.join(root, 'loop'));
    await expect(resolvePaths(root, [path.join(root, 'loop')])).rejects.toMatchObject({ code: 'access' });
  },
];
export { pathAList as pathAHooks };
