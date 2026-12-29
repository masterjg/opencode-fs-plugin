import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { expect } from 'vitest';
import type { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Input as TrashInput } from '@/tools/filesystem/modify/trash/input.js';
import { TrashTool } from '@/tools/filesystem/modify/trash-tool.js';
import { fixtureSupport as writeFixtureSupport } from '@support/tools/filesystem/write/fixture-support.js';

const dataDir = (root: string): string => path.join(path.dirname(root), 'data');
const trashRoot = (root: string): string => path.join(dataDir(root), 'Trash');
const filesRoot = (root: string): string => path.join(trashRoot(root), 'files');
const xdgEnv = (root: string): Readonly<Record<string, string | undefined>> => Object.fromEntries([
  ['XDG_DATA_HOME', dataDir(root)],
]);

const readFile = async (root: string, relative: string): Promise<string> => await fs.readFile(
  path.join(root, relative),
  'utf8',
);

interface TrashFixture {
  readonly exists: (relative: string) => Promise<boolean>;
  readonly invoke: (input: Ro<TrashInput>) => Promise<ToolResult>;
  readonly mkdir: (relative: string) => Promise<string>;
  readonly permission: Ro<RecordingPermissionGate>;
  readonly root: string;
  readonly runtime: Ro<Runtime>;
  readonly write: (relative: string, content?: string) => Promise<string>;
}

interface TrashOptions {
  readonly env?: (root: string) => Readonly<Record<string, string | undefined>>;
  readonly runtimeOverrides?: Readonly<Record<string, unknown>>;
}

const withFixture = async (
  run: (fixture: Ro<TrashFixture>) => void | Promise<void>,
  options: Ro<TrashOptions> = {},
): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (base): Promise<void> => {
    const tool = new TrashTool();
    await run({
      exists: base.exists,
      invoke: async (input: Ro<TrashInput>): Promise<ToolResult> => await writeFixtureSupport.invoke(
        tool,
        base,
        input,
      ),
      mkdir: base.mkdir,
      permission: base.permission,
      root: base.root,
      runtime: base.runtime,
      write: base.write,
    });
  }, {
    env: options.env ?? xdgEnv,
    ...typeof options.runtimeOverrides === 'undefined' ? {} : { runtimeOverrides: options.runtimeOverrides },
  });
};

const expectFailure = async (code: string, options: Ro<TrashOptions> = {}): Promise<void> => {
  await withFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await expect(fixture.invoke({ paths: ['alpha.txt'] })).rejects.toMatchObject({ code });
  }, options);
};

/** Shared trash fixture, path, and failure assertion helpers. */
export const trashSupport = {
  dataDir,
  expectFailure,
  filesRoot,
  readFile,
  trashRoot,
  withFixture,
  xdgEnv,
};
