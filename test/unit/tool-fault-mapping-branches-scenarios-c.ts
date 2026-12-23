import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  harness,
  type Scenario,
} from './tool-fault-mapping-harness.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { lsTool } from '../../src/tools/ls.js';
import { runSpec } from '../helpers.js';

const scenarioOf = (name: string, run: (context: DeepReadonly<CaseContext>) => Promise<void>): Scenario => [name, run];

export const SCENARIOS_C: readonly Scenario[] = [
  scenarioOf(
    'renders explicit and listed symlinks with unreadable targets',
    async ({ root, sb }): Promise<void> => {
      await harness.put(root, 'target.txt');
      await fs.symlink('target.txt', path.join(root, 'link'));
      const linked = await runSpec(
        lsTool,
        { long: true, paths: ['link'] },
        sb,
      );
      expect(linked.result.stdout.toString()).toContain('link -> target.txt');
      const broken = await harness.runFault(lsTool, { long: true, paths: ['link'] }, sb, {
        code: 'EACCES',
        op: 'readlink',
        path: 'link',
      });
      expect(broken.result.stdout.toString()).not.toContain('->');
      await fs.mkdir(path.join(root, 'dir'));
      await fs.symlink('target.txt', path.join(
        root,
        'dir',
        'inner',
      ));
      const listed = await harness.runFault(lsTool, { long: true, paths: ['dir'] }, sb, {
        code: 'EACCES',
        op: 'readlink',
        path: path.join('dir', 'inner'),
      });
      expect(listed.result.stdout.toString()).not.toContain('->');
    },
  ),
  scenarioOf(
    'maps a directory read failure and skips vanished entries',
    async ({ root, sb }): Promise<void> => {
      await fs.mkdir(path.join(root, 'blocked'));
      await harness.fault(lsTool, { paths: ['blocked'] }, sb, {
        code: 'EACCES',
        op: 'readdir',
        path: 'blocked',
      });
      await fs.mkdir(path.join(root, 'mixed'));
      await harness.put(root, path.join('mixed', 'kept'));
      await harness.put(root, path.join('mixed', 'gone'));
      const listing = await harness.runFault(lsTool, { paths: ['mixed'] }, sb, {
        code: 'ENOENT',
        op: 'lstat',
        path: path.join('mixed', 'gone'),
      });
      expect(listing.result.stdout.toString().trim()).toBe('kept');
    },
  ),
];
