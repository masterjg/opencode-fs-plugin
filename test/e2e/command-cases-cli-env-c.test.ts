import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseRow,
  commandCase,
  nodeStage,
  parsed,
  register,
  runNode,
  runPipe,
} from './command-support-cli-runner.js';
import { type EnvFileSource, MAX_ENV_FILE_BYTES } from '../../src/core/env-file.js';
import {
  expectMetadataClean,
  markerScript,
  source,
  writeFileAt,
} from './command-support-cli-fixture.js';
import {
  magic0,
  magic1,
  magic42,
} from '../magic-numbers.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';
import { pathExists } from '../helpers.js';
import { resolveCommandEnvFiles } from '../../src/tools/command.js';

const validateEnvFileResolution = async (): Promise<void> => {
  await Promise.resolve();
  expect(resolveCommandEnvFiles(NO_VALUE, '/project')).toEqual([]);
  expect(resolveCommandEnvFiles([
    'a.env',
    '/abs/b.env',
    'a.env',
    './a.env',
  ], '/project')).toEqual([
    { index: magic0, path: path.resolve('/project', 'a.env') },
    { index: magic1, path: '/abs/b.env' },
  ]);
  expect(resolveCommandEnvFiles([
    'x.env',
    'y.env',
    'x.env',
  ], '/project')).toEqual([
    { index: magic0, path: path.resolve('/project', 'x.env') },
    { index: magic1, path: path.resolve('/project', 'y.env') },
  ]);
};

const validateEnvFileRejection = (): void => {
  const invalid: readonly unknown[] = [
    'nope',
    null,
    magic42,
    [''],
    [magic1],
    ['a\0b'],
  ];
  for (const raw of invalid) {
    expect((): EnvFileSource[] => resolveCommandEnvFiles(raw, '/project')).toThrow(/commandEnvFiles/u);
  }
};

const ROWS: readonly CaseRow[] = [
  commandCase('command env files', 'rejects an oversized file before spawning', async ({ root, sb }): Promise<void> => {
    const marker = path.join(root, 'spawned-huge');
    const file = await writeFileAt(path.join(root, 'huge.env'), `A=${'x'.repeat(MAX_ENV_FILE_BYTES)}`);
    await expect(runNode(
      sb,
      markerScript(marker),
      { commandEnvFiles: [source(file)] },
    )).rejects.toMatchObject({
      code: 'invalid',
    });
    expect(await pathExists(marker)).toBe(false);
  }),
  commandCase(
    'command env files',
    'follows a configured symlink to a regular env file',
    async ({ root, sb }): Promise<void> => {
      const target = await writeFileAt(path.join(root, 'real.env'), 'FS_ENV_LINK=followed\n');
      const link = path.join(root, '.env');
      await fs.symlink(target, link);
      const result = await runNode(sb, "process.stdout.write(process.env.FS_ENV_LINK ?? 'missing')", {
        commandEnvFiles: [source(link)],
      });
      expect(parsed(result).stdout).toBe('followed');
    },
  ),
  commandCase(
    'command env files',
    'passes file entries into a pipe command stage',
    async ({ root, sb }): Promise<void> => {
      const file = await writeFileAt(path.join(root, '.env'), 'FS_PIPE_ENV=from-file\n');
      const result = await runPipe(
        sb,
        {
          stages: [nodeStage("process.stdout.write(process.env.FS_PIPE_ENV ?? 'missing')"), { tool: 'cat' }],
        },
        { commandEnvFiles: [source(file)] },
      );
      expect(result.result.stdout.toString()).toBe('from-file');
    },
  ),
  commandCase(
    'command env files',
    'does not add file-derived values to result metadata',
    async ({ root, sb }): Promise<void> => {
      const file = await writeFileAt(path.join(root, '.env'), 'FS_ENV_SECRET=fs-env-metadata-3b8c\n');
      const result = await runNode(sb, "process.stdout.write(process.env.FS_ENV_SECRET ?? 'missing')", {
        commandEnvFiles: [source(file)],
      });
      expectMetadataClean(result, 'fs-env-metadata-3b8c');
      expect(parsed(result).stdout).toBe('fs-env-metadata-3b8c');
    },
  ),
  commandCase('command env files', 'validates and resolves the commandEnvFiles option', async (): Promise<void> => {
    await validateEnvFileResolution();
    validateEnvFileRejection();
  }),
];

register(ROWS);
