import * as path from 'node:path';
import {
  expectOptionRejections,
  expectSetupRejection,
  findTool,
  runTool,
} from './plugin-support-tools.js';
import {
  type Harness,
  load,
  type Loaded,
  setupContext,
  start,
  type Started,
  type TestCase,
  testCase,
  type Tool,
  type ToolResult,
  trackedRoot,
} from './plugin-support-harness.js';
import { makePluginHarness, pathExists } from '../helpers.js';
import {
  namedKey18,
  namedKey37,
  namedKey58,
  namedKey62,
} from '../named-keys.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { EXTRA_REGISTRATION_CASES } from './plugin-support-registration-extra.js';
import { mv } from '../magic-numbers.js';
import plugin from '../../src/index.js';
import { recordOf } from '../values.js';

type OptionValues = readonly unknown[] | ((root: string) => readonly unknown[]);
type Pattern = DeepReadonly<RegExp>;

const keyed = (key: string, value: unknown): Record<string, unknown> => ({ [key]: value });

const COMMAND_PATHS_VALUES = (root: string): readonly unknown[] => [
  'nope',
  [''],
  ['relative/bin'],
  [root],
];
const scalarValues: readonly unknown[] = ['nope', null];
const ENV_VAR_VALUES: readonly unknown[] = [
  ...scalarValues,
  [],
  keyed(namedKey58, '/tmp/bin'),
  keyed(namedKey62, '/tmp'),
  keyed(namedKey18, 'x'),
  keyed(namedKey37, mv('magic1')),
  keyed(namedKey37, 'x\0y'),
];
const ENV_FILE_VALUES: readonly unknown[] = [
  'nope',
  null,
  [''],
  [mv('magic1')],
  ['a\0b'],
];

const optionCase = function optionCase(
  name: string,
  option: string,
  pattern: Pattern,
  values: OptionValues,
): TestCase {
  return testCase(name, async (): Promise<void> => {
    const root: string = await trackedRoot();
    const resolved: readonly unknown[] = typeof values === 'function' ? values(root) : values;
    await expectOptionRejections({
      option,
      pattern,
      root,
      values: resolved,
    });
  });
};

type NoRootRunner = () => Promise<void>;
const NO_ROOT_TITLE: string = 'fails when no root can be determined';

const runNoRootCase: NoRootRunner = async function runNoRootCase(): Promise<void> {
  const harness: Harness = makePluginHarness('');
  harness.context.location = { directory: '', project: { canonical: '' } };
  await expect(plugin.setup(setupContext(harness.context))).rejects.toThrow(/sandbox root/u);
};

const noRootCase = testCase(NO_ROOT_TITLE, runNoRootCase);

const BASE_REGISTRATION_CASES: readonly TestCase[] = [
  noRootCase,
  testCase('registers the fs namespace and native tools', async (): Promise<void> => {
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
    expect(mkdir?.options).toMatchObject({ namespace: 'fs', permission: 'fs_mkdir' });
    const command: Tool | undefined = findTool(editor, 'command');
    const commandInput: Record<string, unknown> = recordOf(command?.input, 'command input');
    expect(recordOf(commandInput.properties, 'properties')).toHaveProperty('envVars');
    expect(commandInput.additionalProperties).toBe(false);
  }),
  testCase('uses the session location as the root, ignoring a root option', async (): Promise<void> => {
    const root: string = await trackedRoot();
    const elsewhere: string = await trackedRoot();
    const { editor }: Started = await start(root, { root: elsewhere });
    const result: ToolResult = await runTool(
      editor,
      'mkdir',
      { path: 'one', verbose: true },
    );
    expect(result.metadata.bytes).toBeGreaterThan(mv('magic0'));
    expect(await pathExists(path.join(root, 'one'))).toBe(true);
    expect(await pathExists(path.join(elsewhere, 'one'))).toBe(false);
  }),
  optionCase(
    'rejects invalid concurrency',
    'concurrency',
    /concurrency/u,
    [mv('magic0')],
  ),
  optionCase(
    'rejects invalid commandPaths',
    'commandPaths',
    /commandPaths/u,
    COMMAND_PATHS_VALUES,
  ),
  optionCase(
    'rejects invalid commandEnvVars',
    'commandEnvVars',
    /commandEnvVars/u,
    ENV_VAR_VALUES,
  ),
  testCase('rejects commandPaths inside the filesystem root project', async (): Promise<void> => {
    await expectSetupRejection(
      '/',
      { commandPaths: ['/tmp'] },
      /project root or inside/u,
    );
  }),
  optionCase(
    'rejects invalid commandEnvFiles',
    'commandEnvFiles',
    /commandEnvFiles/u,
    ENV_FILE_VALUES,
  ),
];

export const REGISTRATION_CASES: readonly TestCase[] = [
  ...BASE_REGISTRATION_CASES,
  ...EXTRA_REGISTRATION_CASES,
];
