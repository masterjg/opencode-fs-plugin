import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  makeCommandPath,
  start,
  type Started,
  type TestCase,
  type ToolResult,
  trackedRoot,
  writeProbe,
} from './plugin-support-harness.js';
import {
  runNode,
  runTool,
} from './plugin-support-tools.js';
import { expect } from 'vitest';
import { magic0 } from '../magic-numbers.js';
import { pathExists } from '../helpers.js';

export const EXTRA_REGISTRATION_CASES: readonly TestCase[] = [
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
