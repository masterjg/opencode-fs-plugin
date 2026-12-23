import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  expectOptionRejections,
  expectSetupRejection,
  findTool,
  runNode,
  runTool,
} from './plugin-support-tools.js';
import {
  type Harness,
  load,
  type Loaded,
  makeCommandPath,
  setupContext,
  start,
  type Started,
  type TestCase,
  type Tool,
  type ToolResult,
  trackedRoot,
  writeProbe,
} from './plugin-support-harness.js';
import { magic0, magic1 } from '../magic-numbers.js';
import { makePluginHarness, pathExists } from '../helpers.js';
import {
  namedKey18,
  namedKey37,
  namedKey58,
  namedKey62,
} from '../named-keys.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import plugin from '../../src/index.js';
import { recordOf } from '../values.js';

export const REGISTRATION_CASES: readonly TestCase[] = [
  {
    name: 'fails when no root can be determined',
    run: async (): Promise<void> => {
      const harness: Harness = makePluginHarness('');
      harness.context.location = { directory: '', project: { canonical: '' } };
      await expect(plugin.setup(setupContext(harness.context))).rejects.toThrow(/sandbox root/u);
    },
  },
  {
    name: 'registers the fs namespace and native tools',
    run: async (): Promise<void> => {
      const { editor }: Loaded = await load();
      expect(editor.namespaceValue).toMatchObject({ name: 'fs' });
      expect(editor.tools.map((tool: DeepReadonly<Tool>): string => tool.name)).toEqual(
        expect.arrayContaining([
          'mkdir',
          'rmdir',
          'rm',
          'cp',
          'mv',
          'pipe',
        ]),
      );
      const mkdir: Tool | undefined = findTool(editor, 'mkdir');
      expect(mkdir?.options).toMatchObject({
        namespace: 'fs',
        permission: 'fs_mkdir',
      });
      const command: Tool | undefined = findTool(editor, 'command');
      const commandInput: Record<string, unknown> = recordOf(command?.input, 'command input');
      expect(recordOf(commandInput.properties, 'properties')).toHaveProperty('envVars');
      expect(commandInput.additionalProperties).toBe(false);
    },
  },
  {
    name: 'uses the session location as the root, ignoring a root option',
    run: async (): Promise<void> => {
      const root: string = await trackedRoot();
      const elsewhere: string = await trackedRoot();
      const { editor }: Started = await start(root, { root: elsewhere });
      const result: ToolResult = await runTool(
        editor,
        'mkdir',
        { path: 'one', verbose: true },
      );
      expect(result.metadata.bytes).toBeGreaterThan(magic0);
      expect(await pathExists(path.join(root, 'one'))).toBe(true);
      expect(await pathExists(path.join(elsewhere, 'one'))).toBe(false);
    },
  },
  {
    name: 'rejects invalid concurrency',
    run: async (): Promise<void> => {
      const root: string = await trackedRoot();
      await expectSetupRejection(
        root,
        { concurrency: magic0 },
        /concurrency/u,
      );
    },
  },
  {
    name: 'rejects invalid commandPaths',
    run: async (): Promise<void> => {
      const root: string = await trackedRoot();
      await expectOptionRejections(
        root,
        'commandPaths',
        [
          'nope',
          [''],
          ['relative/bin'],
          [root],
        ],
        /commandPaths/u,
      );
    },
  },
  {
    name: 'rejects invalid commandEnvVars',
    run: async (): Promise<void> => {
      const root: string = await trackedRoot();
      await expectOptionRejections(
        root,
        'commandEnvVars',
        [
          'nope',
          null,
          [],
          { [namedKey58]: '/tmp/bin' },
          { [namedKey62]: '/tmp' },
          { [namedKey18]: 'x' },
          { [namedKey37]: magic1 },
          { [namedKey37]: 'x\0y' },
        ],
        /commandEnvVars/u,
      );
    },
  },
  {
    name: 'rejects commandPaths inside the filesystem root project',
    run: async (): Promise<void> => {
      await expectSetupRejection(
        '/',
        { commandPaths: ['/tmp'] },
        /project root or inside/u,
      );
    },
  },
  {
    name: 'rejects invalid commandEnvFiles',
    run: async (): Promise<void> => {
      const root: string = await trackedRoot();
      await expectOptionRejections(
        root,
        'commandEnvFiles',
        [
          'nope',
          null,
          [''],
          [magic1],
          ['a\0b'],
        ],
        /commandEnvFiles/u,
      );
    },
  },
  {
    name: 'resolves a relative commandEnvFiles path against the project root',
    run: async (): Promise<void> => {
      const root: string = await trackedRoot();
      const dir: string = await makeCommandPath('fs-command-plugin-env-file-');
      await writeProbe(dir, 'process.stdout.write(process.env.FS_RELATIVE_ENV ?? "missing")');
      await fs.writeFile(path.join(root, '.env'), 'FS_RELATIVE_ENV=relative-ok\n');
      const { editor, cleanup }: Started = await start(root, {
        commandEnvFiles: ['.env'],
        commandPaths: [dir],
      });
      try {
        const result: ToolResult = await runTool(
          editor,
          'command',
          { command: 'fs-command-probe' },
        );
        expect(JSON.parse(result.content)).toMatchObject({ exitCode: magic0, stdout: 'relative-ok' });
      } finally {
        await Promise.resolve(cleanup());
      }
    },
  },
  {
    name: 'fails a command per call, before spawn, when a configured env file is missing',
    run: async (): Promise<void> => {
      const root: string = await trackedRoot();
      const marker: string = path.join(root, 'spawned-missing-env');
      await fs.writeFile(path.join(root, '.env'), 'FS_PRESENT=1\n');
      const { editor, cleanup }: Started = await start(root, {
        commandEnvFiles: [
          '.env',
          'missing.env',
          'missing.env',
        ],
      });
      try {
        const result: ToolResult = await runNode(
          editor,
          `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "ran")`,
        );
        expect(result.content).toMatch(/^ERROR: commandEnvFiles\[1\] \(".*missing\.env"\)/u);
        expect(result.metadata).toMatchObject({ code: 'not-found', ok: false });
        expect(await pathExists(marker)).toBe(false);
      } finally {
        await Promise.resolve(cleanup());
      }
    },
  },
];
