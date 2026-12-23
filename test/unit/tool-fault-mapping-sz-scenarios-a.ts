import * as fs from 'node:fs/promises';
import {
  harness,
  type Scenario,
} from './tool-fault-mapping-harness.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { magic1 } from '../magic-numbers.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { sedTool } from '../../src/tools/sed.js';
import { touchTool } from '../../src/tools/touch.js';
import { truncateTool } from '../../src/tools/truncate.js';

const sedInput = function sedInput(script: string): {
  inPlace: true;
  paths: string[];
  script: string;
} {
  return {
    inPlace: true,
    paths: ['edit.txt'],
    script,
  };
};

const sedReadFailure = async function sedReadFailure(sb: DeepReadonly<Sandbox>, root: string): Promise<string> {
  const file: string = await harness.put(
    root,
    'edit.txt',
    'foo\n',
  );
  await harness.fault(
    sedTool,
    sedInput('s/foo/bar/'),
    sb,
    {
      code: 'EACCES',
      op: 'readFile',
      path: 'edit.txt',
    },
  );
  return file;
};

const sedChmodAndRename = async function sedChmodAndRename(
  file: string,
  sb: DeepReadonly<Sandbox>,
): Promise<void> {
  const tolerated = await harness.runFault(
    sedTool,
    sedInput('s/foo/bar/'),
    sb,
    {
      code: 'EPERM',
      op: 'chmod',
      path: 'opencode-sed-',
    },
  );
  expect(tolerated.result.metadata.files).toEqual(['edit.txt']);
  expect(await fs.readFile(file, 'utf8')).toBe('bar\n');
  await harness.fault(
    sedTool,
    sedInput('s/bar/baz/'),
    sb,
    {
      code: 'EACCES',
      op: 'rename',
      path: 'opencode-sed-',
    },
  );
};

const sedCase = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  const file: string = await sedReadFailure(sb, root);
  await sedChmodAndRename(file, sb);
};

const touchCase = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await harness.put(root, 'touch.txt');
  await harness.fault(touchTool, { paths: ['touch.txt'] }, sb, {
    code: 'EACCES',
    op: 'lstat',
    path: 'touch.txt',
    skip: magic1,
  });
  await harness.fault(touchTool, { paths: ['added.txt'] }, sb, {
    code: 'EACCES',
    op: 'open',
    path: 'added.txt',
  });
  await harness.fault(touchTool, { paths: ['touch.txt'] }, sb, {
    code: 'EPERM',
    op: 'utimes',
    path: 'touch.txt',
  });
};

const truncateCase = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await harness.put(
    root,
    'cut.txt',
    'abcdef',
  );
  await harness.fault(truncateTool, { paths: ['cut.txt'], size: '2' }, sb, {
    code: 'EACCES',
    op: 'lstat',
    path: 'cut.txt',
    skip: magic1,
  });
  await harness.fault(truncateTool, { paths: ['fresh.txt'], size: '0' }, sb, {
    code: 'EACCES',
    op: 'open',
    path: 'fresh.txt',
  });
  await harness.fault(truncateTool, { paths: ['cut.txt'], size: '3' }, sb, {
    code: 'EACCES',
    op: 'truncate',
    path: 'cut.txt',
  });
};

const scenarioOf = (name: string, run: (context: DeepReadonly<CaseContext>) => Promise<void>): Scenario => [name, run];

export const SZ_SCENARIOS_A: readonly Scenario[] = [
  scenarioOf('maps sed in-place read, chmod and rename failures', sedCase),
  scenarioOf('maps touch lstat, create and utimes failures', touchCase),
  scenarioOf('maps truncate lstat, create and truncate failures', truncateCase),
];
