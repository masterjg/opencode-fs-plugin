import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { aroundEach, expect } from 'vitest';
import {
  expectCreated,
  output,
  runMktemp,
} from './fs-mutation-support-mktemp.js';
import { describeScenarios } from './fs-mutation-support-tables.js';
import { expectRequested } from './fs-mutation-support-asserts.js';
import { installMutationRuntime } from './fs-mutation-support-runtime.js';
import { magic260 } from '../magic-numbers.js';
import type { RunSpecResult } from '../helpers.js';
aroundEach(installMutationRuntime);

describeScenarios([
  [
    'mktemp hardening',
    'gates an outside tmpdir and creates nothing when denied',
    async ({ outside, sb }): Promise<void> => {
      await expect(runMktemp(
        sb,
        { template: 't.XXX', tmpdir: outside },
        { deny: true },
      )).rejects.toThrow(
        'permission denied by test',
      );
      expect(await fs.readdir(outside)).toEqual([]);
      const allowed: RunSpecResult<unknown> = await runMktemp(sb, { template: 't.XXX', tmpdir: outside });
      await expectCreated(allowed, path.join(outside, 't.000'));
      expectRequested(
        allowed,
        'external_directory',
        [`${outside}/*`],
      );
    },
  ],
  [
    'mktemp hardening',
    'gates a tmpdir symlink by its outside target',
    async ({
      root,
      outside,
      sb,
    }): Promise<void> => {
      const linkTarget: string = path.join(root, 'tmplink');
      await fs.symlink(
        outside,
        linkTarget,
        'dir',
      );
      await expect(runMktemp(
        sb,
        { template: 't.XXX', tmpdir: 'tmplink' },
        { deny: true },
      )).rejects.toThrow(
        'permission denied by test',
      );
      expect(await fs.readdir(outside)).toEqual([]);
      const allowed: RunSpecResult<unknown> = await runMktemp(sb, { template: 't.XXX', tmpdir: 'tmplink' });
      expect(output(allowed)).toBe(`${outside}/t.000`);
      expectRequested(
        allowed,
        'external_directory',
        [`${outside}/*`],
      );
    },
  ],
  [
    'mktemp hardening',
    'maps a creation failure to a stable error code',
    async ({ root, sb }): Promise<void> => {
      const longTemplate: string = `${'a'.repeat(magic260)}.XXX`;
      await expect(runMktemp(sb, { template: longTemplate, tmpdir: root })).rejects.toMatchObject({ code: 'io' });
    },
  ],
]);
