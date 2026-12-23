import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  harness,
  type Scenario,
} from './tool-fault-mapping-harness.js';
import { birthStats } from './tool-fault-mapping-fixtures.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { faultRuntime } from './fault-proxy.js';
import { magic1 } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { runSpec } from '../helpers.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { statTool } from '../../src/tools/stat.js';
import { trashTool } from '../../src/tools/trash.js';

const trashDirectoryFailures = async function trashDirectoryFailures(sb: DeepReadonly<Sandbox>): Promise<void> {
  await harness.fault(trashTool, { paths: ['a.txt'] }, sb, {
    code: 'EACCES',
    op: 'mkdir',
    path: 'Trash/files',
  });
  await harness.fault(trashTool, { paths: ['a.txt'] }, sb, {
    code: 'EACCES',
    op: 'writeFile',
    path: '.trashinfo',
  });
  harness.add({
    code: 'EXDEV',
    op: 'rename',
    path: 'a.txt',
  });
  await harness.fault(
    trashTool,
    { paths: ['a.txt'] },
    sb,
    {
      code: 'EACCES',
      op: 'unlink',
      path: '.trashinfo',
    },
    'cross-device',
  );
};

const trashRenameFailure = async function trashRenameFailure(sb: DeepReadonly<Sandbox>): Promise<void> {
  await harness.fault(trashTool, { paths: ['a.txt'] }, sb, {
    code: 'EACCES',
    op: 'rename',
    path: 'a.txt',
  });
};

const trashCase = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  const previousDataHome: string | undefined = faultRuntime().env.XDG_DATA_HOME;
  faultRuntime().env.XDG_DATA_HOME = path.join(root, 'data');
  try {
    await harness.put(
      root,
      'a.txt',
      'a',
    );
    await trashDirectoryFailures(sb);
    await trashRenameFailure(sb);
  } finally {
    if (previousDataHome === NO_VALUE) {
      delete faultRuntime().env.XDG_DATA_HOME;
    } else {
      faultRuntime().env.XDG_DATA_HOME = previousDataHome;
    }
  }
};

const statSymlinkCase = async function statSymlinkCase({ root, sb }: DeepReadonly<CaseContext>): Promise<void> {
  await harness.put(root, 'a.txt');
  await fs.symlink('a.txt', path.join(root, 'link'));
  const linked = await runSpec(
    statTool,
    { paths: ['link'] },
    sb,
  );
  expect(linked.result.stdout.toString()).toContain("'link' -> 'a.txt'");
  const followed = await runSpec(
    statTool,
    { follow: true, paths: ['link'] },
    sb,
  );
  expect(followed.result.stdout.toString()).not.toContain('->');
  const names = await runSpec(
    statTool,
    { format: '%N', paths: ['a.txt', 'link'] },
    sb,
  );
  expect(names.result.stdout.toString()).toContain("'link' -> 'a.txt'");
  expect(names.result.stdout.toString()).toContain("'a.txt'");
  const unreadable = await harness.runFault(statTool, { paths: ['link'] }, sb, {
    code: 'EACCES',
    op: 'readlink',
    path: 'link',
  });
  expect(unreadable.result.stdout.toString()).not.toContain('->');
};

const birthTimeCase = async function birthTimeCase({ root, sb }: DeepReadonly<CaseContext>): Promise<void> {
  await harness.put(root, 'birth.txt');
  const fake: Record<string, unknown> = birthStats();
  const formatted = await harness.runFault(statTool, { format: '%w', paths: ['birth.txt'] }, sb, {
    op: 'lstat',
    path: 'birth.txt',
    skip: magic1,
    value: fake,
  });
  expect(formatted.result.stdout.toString()).toBe('-');
  const plain = await harness.runFault(statTool, { paths: ['birth.txt'] }, sb, {
    op: 'lstat',
    path: 'birth.txt',
    skip: magic1,
    value: fake,
  });
  expect(plain.result.stdout.toString()).toContain(' Birth: -');
};

const scenarioOf = (name: string, run: (context: DeepReadonly<CaseContext>) => Promise<void>): Scenario => [name, run];

export const SZ_SCENARIOS_B: readonly Scenario[] = [
  scenarioOf('maps trash directory, info and rename failures', trashCase),
  scenarioOf('reads symlink targets and maps readlink failures', statSymlinkCase),
  scenarioOf('renders a missing birth time as a dash', birthTimeCase),
];
