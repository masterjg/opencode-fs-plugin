import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type Scenario,
  scenarioOf,
} from './tool-fault-mapping-harness.js';
import {
  seedFor,
  toolHarness,
} from './tool-fault-mapping-failures.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import type { Sandbox } from '../../src/core/sandbox.js';
import { sedTool } from '../../src/tools/sed.js';
import { touchTool } from '../../src/tools/touch.js';
import { truncateTool } from '../../src/tools/truncate.js';

const sedInput = (script: string): {
  inPlace: true;
  paths: string[];
  script: string;
} => ({ ...{ inPlace: true, paths: ['edit.txt'] }, ...{ script } });

const sedEditCase = async (
  root: string,
  sb: DeepReadonly<Sandbox>,
): Promise<string> => {
  const file: string = path.join(root, 'edit.txt');
  await seedFor(root)([['edit.txt', 'foo\n']]);
  await toolHarness(sedTool).fail(sb, [[sedInput('s/foo/bar/'), 'readFile:edit.txt']]);
  const tolerated = await toolHarness(sedTool).fault(sb, [sedInput('s/foo/bar/'), 'chmod:opencode-sed-:EPERM']);
  expect(tolerated.result.metadata.files).toEqual(['edit.txt']);
  return file;
};

export const SZ_SCENARIOS_A: readonly Scenario[] = [
  scenarioOf('maps sed in-place read, chmod and rename failures', async ({ root, sb }): Promise<void> => {
    const file: string = await sedEditCase(root, sb);
    expect(await fs.readFile(file, 'utf8')).toBe('bar\n');
    await toolHarness(sedTool).fail(sb, [[sedInput('s/bar/baz/'), 'rename:opencode-sed-']]);
  }),
  scenarioOf('maps touch lstat, create and utimes failures', async ({ root, sb }): Promise<void> => {
    await seedFor(root)([['touch.txt', 'x']]);
    await toolHarness(touchTool).fail(sb, [[{ paths: ['touch.txt'] }, 'lstat:touch.txt:EACCES:1']]);
    await toolHarness(touchTool).fail(sb, [[{ paths: ['added.txt'] }, 'open:added.txt']]);
    await toolHarness(touchTool).fail(sb, [[{ paths: ['touch.txt'] }, 'utimes:touch.txt:EPERM']]);
  }),
  scenarioOf('maps truncate lstat, create and truncate failures', async ({ root, sb }): Promise<void> => {
    await seedFor(root)([['cut.txt', 'abcdef']]);
    await toolHarness(truncateTool).fail(sb, [[{ paths: ['cut.txt'], size: '2' }, 'lstat:cut.txt:EACCES:1']]);
    await toolHarness(truncateTool).fail(sb, [[{ paths: ['fresh.txt'], size: '0' }, 'open:fresh.txt']]);
    await toolHarness(truncateTool).fail(sb, [[{ paths: ['cut.txt'], size: '3' }, 'truncate:cut.txt']]);
  }),
];
