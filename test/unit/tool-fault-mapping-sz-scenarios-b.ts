import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { type Fault, faultRuntime } from './fault-proxy.js';
import {
  harness,
  scenarioOf,
  valueFault,
} from './tool-fault-mapping-harness.js';
import { seedFor, toolHarness } from './tool-fault-mapping-failures.js';
import { birthStats } from './tool-fault-mapping-fixtures.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { statTool } from '../../src/tools/stat.js';
import { trashTool } from '../../src/tools/trash.js';

const STAT_LINK = { paths: ['link'] };
const STAT_NAMES = { format: '%N', paths: ['a.txt', 'link'] };

const statStdout = async function statStdout(sb: DeepReadonly<Sandbox>, input: unknown): Promise<string> {
  const result = await toolHarness(statTool).run(sb, input);
  return result.result.stdout.toString();
};

const trashDirectoryFailures = async function trashDirectoryFailures(sb: DeepReadonly<Sandbox>): Promise<void> {
  await toolHarness(trashTool).fail(sb, [[{ paths: ['a.txt'] }, 'mkdir:Trash/files']]);
  await toolHarness(trashTool).fail(sb, [[{ paths: ['a.txt'] }, 'writeFile:.trashinfo']]);
  harness.addFault(
    'rename',
    'a.txt',
    'EXDEV',
  );
  await toolHarness(trashTool).fail(sb, [[{ paths: ['a.txt'] }, 'unlink:.trashinfo:EACCES:0:cross-device']]);
};

export const SZ_SCENARIOS_B = [
  scenarioOf('maps trash directory, info and rename failures', async ({ root, sb }): Promise<void> => {
    const previousDataHome: string | undefined = faultRuntime().env.XDG_DATA_HOME;
    faultRuntime().env.XDG_DATA_HOME = path.join(root, 'data');
    try {
      await seedFor(root)([['a.txt', 'a']]);
      await trashDirectoryFailures(sb);
      await toolHarness(trashTool).fail(sb, [[{ paths: ['a.txt'] }, 'rename:a.txt']]);
    } finally {
      if (previousDataHome === NO_VALUE) {
        delete faultRuntime().env.XDG_DATA_HOME;
      } else {
        faultRuntime().env.XDG_DATA_HOME = previousDataHome;
      }
    }
  }),
  scenarioOf('reads symlink targets and maps readlink failures', async ({ root, sb }): Promise<void> => {
    await seedFor(root)([['a.txt', 'x']]);
    await fs.symlink('a.txt', path.join(root, 'link'));
    expect(await statStdout(sb, STAT_LINK)).toContain("'link' -> 'a.txt'");
    expect(await statStdout(sb, { ...STAT_LINK, follow: true })).not.toContain('->');
    const names: string = await statStdout(sb, STAT_NAMES);
    expect(names).toContain("'link' -> 'a.txt'");
    expect(names).toContain("'a.txt'");
    const unreadable = await toolHarness(statTool).fault(sb, [STAT_LINK, 'readlink:link']);
    expect(unreadable.result.stdout.toString()).not.toContain('->');
  }),
  scenarioOf('renders a missing birth time as a dash', async ({ root, sb }): Promise<void> => {
    await seedFor(root)([['birth.txt', 'x']]);
    const fake: Record<string, unknown> = birthStats();
    const input = { paths: ['birth.txt'] };
    const birthFault = (): Fault => valueFault(
      'lstat',
      'birth.txt',
      fake,
      mv('magic1'),
    );
    const formatted = await toolHarness(statTool).value(sb, [{ ...input, format: '%w' }, birthFault()]);
    expect(formatted.result.stdout.toString()).toBe('-');
    const plain = await toolHarness(statTool).value(sb, [input, birthFault()]);
    expect(plain.result.stdout.toString()).toContain(' Birth: -');
  }),
];
