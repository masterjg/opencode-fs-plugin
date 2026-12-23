import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseRow,
  commandCase,
  parsed,
  register,
  runNode,
  runNodeWith,
} from './command-support-cli-runner.js';
import {
  failure,
  markerScript,
  source,
  writeFileAt,
} from './command-support-cli-fixture.js';
import { jsonOf, stringOf } from '../values.js';
import {
  magic0,
  magic0o000,
  magic1,
} from '../magic-numbers.js';
import {
  namedKey40,
  namedKey41,
  namedKey42,
} from '../named-keys.js';
import {
  pathExists,
  type RunSpecOptions,
  type RunSpecResult,
} from '../helpers.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';

const writeEnvFiles = async (
  root: string,
  first: string,
  second: string,
): Promise<{ readonly one: string; readonly two: string }> => {
  const one = await writeFileAt(path.join(root, '.env'), first);
  const two = await writeFileAt(path.join(root, '.env.local'), second);
  return { one, two };
};

const missingEnvFilesTest = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  const cases: readonly { readonly code: string; readonly file: string }[] = [
    { code: 'not-found', file: path.join(root, 'missing.env') },
    { code: 'not-file', file: root },
    { code: 'not-file', file: '/dev/null' },
  ];
  await eachSequential(cases.entries(), async ([index, item]): Promise<void> => {
    const marker = path.join(root, `spawned-${String(index)}`);
    const { message, error } = await failure(
      async (): Promise<RunSpecResult<unknown>> => await runNode(
        sb,
        markerScript(marker),
        { commandEnvFiles: [source(item.file)] },
      ),
    );
    expect(error).toMatchObject({ code: item.code });
    expect(message).toContain('commandEnvFiles[0] ("');
    expect(await pathExists(marker)).toBe(false);
  });
};

const unreadableEnvFileTest = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  if (process.getuid?.() !== magic0) {
    const file = await writeFileAt(path.join(root, 'unreadable.env'), 'FS_ENV_UNREADABLE=1\n');
    await fs.chmod(file, magic0o000);
    const marker = path.join(root, 'spawned-unreadable');
    await expect(runNode(
      sb,
      markerScript(marker),
      { commandEnvFiles: [source(file)] },
    )).rejects.toMatchObject({
      code: 'access',
    });
    expect(await pathExists(marker)).toBe(false);
  }
};

const ROWS: readonly CaseRow[] = [
  commandCase(
    'command env files',
    'merges configured values, files in order, and the per-call overlay',
    async ({ root, sb }): Promise<void> => {
      const { one, two } = await writeEnvFiles(
        root,
        'FS_ENV_MARKER=file-one\nFS_ENV_ONE=one\nFS_ENV_KEEP=keep\nFS_ENV_EMPTY=from-file\n',
        'FS_ENV_MARKER=file-two\nFS_ENV_TWO=two\nFS_ENV_EMPTY=\n',
      );
      const script = [
        'process.stdout.write(JSON.stringify({ marker: process.env.FS_ENV_MARKER,',
        ' one: process.env.FS_ENV_ONE, two: process.env.FS_ENV_TWO,',
        ' keep: process.env.FS_ENV_KEEP, empty: process.env.FS_ENV_EMPTY,',
        ' configured: process.env.FS_ENV_CONFIGURED }))',
      ].join('');
      const result = await runNodeWith(
        sb,
        script,
        { envVars: { [namedKey41]: 'call-value' } },
        {
          commandEnvFiles: [source(one, magic0), source(two, magic1)],
          commandEnvVars: { [namedKey40]: 'yes', [namedKey41]: 'configured' },
        },
      );
      expect(jsonOf(stringOf(parsed(result).stdout))).toEqual({
        configured: 'yes',
        empty: '',
        keep: 'keep',
        marker: 'call-value',
        one: 'one',
        two: 'two',
      });
    },
  ),
  commandCase(
    'command env files',
    'lets a later file override an earlier file and the configured value',
    async ({ root, sb }): Promise<void> => {
      const { one, two } = await writeEnvFiles(
        root,
        'FS_ENV_ORDER=first\n',
        'FS_ENV_ORDER=second\n',
      );
      const result = await runNode(sb, "process.stdout.write(process.env.FS_ENV_ORDER ?? 'missing')", {
        commandEnvFiles: [source(one, magic0), source(two, magic1)],
        commandEnvVars: { [namedKey42]: 'configured' },
      });
      expect(parsed(result).stdout).toBe('second');
    },
  ),
  commandCase(
    'command env files',
    're-reads configured files on every command',
    async ({ root, sb }): Promise<void> => {
      const file = await writeFileAt(path.join(root, '.env'), 'FS_ENV_ROTATE=first\n');
      const options: RunSpecOptions = { commandEnvFiles: [source(file)] };
      const script = "process.stdout.write(process.env.FS_ENV_ROTATE ?? 'missing')";
      expect(parsed(await runNode(
        sb,
        script,
        options,
      )).stdout).toBe('first');
      await fs.writeFile(file, 'FS_ENV_ROTATE=second\n');
      expect(parsed(await runNode(
        sb,
        script,
        options,
      )).stdout).toBe('second');
    },
  ),
  commandCase(
    'command env files',
    'fails before spawning when a configured file is missing, a directory, or a device',
    async (context: DeepReadonly<CaseContext>): Promise<void> => {
      await missingEnvFilesTest(context);
      await unreadableEnvFileTest(context);
    },
  ),
  commandCase(
    'command env files',
    'fails before spawning on malformed file content without leaking values',
    async ({ root, sb }): Promise<void> => {
      const secret = 'fs-env-secret-7d2a';
      const cases: readonly { readonly content: string; readonly match: RegExp }[] = [
        { content: `FS_ENV_OK=1\nBROKEN LINE ${secret}\n`, match: /line 2: expected KEY=VALUE/u },
        { content: `PATH=${secret}\n`, match: /cannot set PATH/u },
        { content: `FS_ENV_SECRET=${secret}\0tail\n`, match: /line 1: FS_ENV_SECRET must not contain NUL/u },
        { content: `FS_ENV_SECRET="${secret}\n`, match: /line 1: unterminated double-quoted value/u },
      ];
      await eachSequential(cases.entries(), async ([index, item]): Promise<void> => {
        const file = await writeFileAt(path.join(root, `bad-${String(index)}.env`), item.content);
        const marker = path.join(root, `spawned-bad-${String(index)}`);
        const { message, error } = await failure(
          async (): Promise<RunSpecResult<unknown>> => await runNode(
            sb,
            markerScript(marker),
            { commandEnvFiles: [source(file)] },
          ),
        );
        expect(error).toMatchObject({ code: 'invalid' });
        expect(message).toMatch(item.match);
        expect(message).not.toContain(secret);
        expect(await pathExists(marker)).toBe(false);
      });
    },
  ),
];

register(ROWS);
