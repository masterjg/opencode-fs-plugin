import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  harness,
  scenarioOf,
} from './tool-fault-mapping-harness.js';
import { expect } from 'vitest';
import { lsTool } from '../../src/tools/ls.js';
import { toolHarness } from './tool-fault-mapping-failures.js';

const LS_LINK = { long: true, paths: ['link'] };
const LS_DIR = { long: true, paths: ['dir'] };
const LS_BLOCKED = { paths: ['blocked'] };
const LS_MIXED = { paths: ['mixed'] };
const DIR_INNER = path.join('dir', 'inner');
const MIXED_GONE = path.join('mixed', 'gone');

export const SCENARIOS_C = [
  scenarioOf('renders explicit and listed symlinks with unreadable targets', async ({ root, sb }): Promise<void> => {
    await harness.put(root, 'target.txt');
    await fs.symlink('target.txt', path.join(root, 'link'));
    const explicit = await toolHarness(lsTool).run(sb, LS_LINK);
    expect(explicit.result.stdout.toString()).toContain('link -> target.txt');
    const broken = await toolHarness(lsTool).fault(sb, [LS_LINK, 'readlink:link']);
    expect(broken.result.stdout.toString()).not.toContain('->');
    await fs.mkdir(path.join(root, 'dir'));
    await fs.symlink('target.txt', path.join(
      root,
      'dir',
      'inner',
    ));
    const listed = await toolHarness(lsTool).fault(sb, [LS_DIR, `readlink:${DIR_INNER}`]);
    expect(listed.result.stdout.toString()).not.toContain('->');
  }),
  scenarioOf('maps a directory read failure and skips vanished entries', async ({ root, sb }): Promise<void> => {
    await fs.mkdir(path.join(root, 'blocked'));
    await toolHarness(lsTool).fail(sb, [[LS_BLOCKED, 'readdir:blocked']]);
    await fs.mkdir(path.join(root, 'mixed'));
    await harness.put(root, path.join('mixed', 'kept'));
    await harness.put(root, path.join('mixed', 'gone'));
    const listing = await toolHarness(lsTool).fault(sb, [LS_MIXED, `lstat:${MIXED_GONE}:ENOENT`]);
    expect(listing.result.stdout.toString().trim()).toBe('kept');
  }),
];
