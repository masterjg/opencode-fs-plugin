import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { aroundEach, expect } from 'vitest';
import {
  expectCreated,
  expectInvalid,
  output,
  runMktemp,
} from './fs-mutation-support-mktemp.js';
import { magic0o700, magic260 } from '../magic-numbers.js';
import {
  modeOf,
  read,
  seed,
  unique,
} from './fs-mutation-support-fixtures.js';
import { pathExists, type RunSpecResult } from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { describeScenarios } from './fs-mutation-support-tables.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expectRequested } from './fs-mutation-support-asserts.js';
import { installMutationRuntime } from './fs-mutation-support-runtime.js';
import { namedKey171 } from '../named-keys.js';
import { runtimeRoots } from '../setup-runtime.js';

aroundEach(installMutationRuntime);

describeScenarios([
  [
    'mktemp hardening',
    'resolves a relative tmpdir inside the sandbox',
    async ({ root, sb }): Promise<void> => {
      const name: string = unique('mktemp-relative');
      const cwdCandidate: string = path.resolve(name);
      expect(await pathExists(cwdCandidate)).toBe(false);
      const result: RunSpecResult<unknown> = await runMktemp(sb, { template: 'f.XXX', tmpdir: name });
      const created: string = await expectCreated(result, path.join(
        root,
        name,
        'f.000',
      ));
      expect(await pathExists(created)).toBe(true);
      expect(await pathExists(cwdCandidate)).toBe(false);
      expectRequested(
        result,
        'fs_mktemp',
        [`${name}/*`],
      );
      expect(
        result.requests.some(
          (request: DeepReadonly<{ action: string }>): boolean => request.action === 'external_directory',
        ),
      ).toBe(false);
    },
  ],
  [
    'mktemp hardening',
    'uses the default template when it is omitted',
    async ({ root, sb }): Promise<void> => {
      const created: string = await expectCreated(
        await runMktemp(sb, { tmpdir: root }),
        path.join(root, 'tmp.0000000000'),
      );
      expect(await pathExists(created)).toBe(true);
    },
  ],
  [
    'mktemp hardening',
    'uses the trusted OS tmpdir when tmpdir is omitted',
    async ({ sb }): Promise<void> => {
      const template: string = `${unique('opencode-fs')}.XXXXXX`;
      const result: RunSpecResult<unknown> = await runMktemp(sb, { template });
      const created: string = output(result);
      runtimeRoots().push(created);
      expect(path.dirname(created)).toBe(path.resolve(os.tmpdir()));
      expect(await pathExists(created)).toBe(true);
      expectRequested(
        result,
        'fs_mktemp',
        [path.join(path.resolve(os.tmpdir()), '*')],
      );
    },
  ],
  [
    'mktemp hardening',
    'creates private temporary directories with explicit modes',
    async ({ root, sb }): Promise<void> => {
      const created: string = output(
        await runMktemp(sb, {
          directory: true,
          template: 'd.XXX',
          tmpdir: root,
        }),
      );
      expect(await modeOf(path.dirname(created), path.basename(created))).toBe(magic0o700);
    },
  ],
  [
    'mktemp hardening',
    'rejects escaping template and suffix components without writing',
    async ({
      root,
      outside,
      sb,
    }): Promise<void> => {
      await eachSequential([
        '/escape',
        '..\\escape',
        '.',
        '..',
        'a\0b',
      ], async (suffix): Promise<void> => {
        await expectInvalid(sb, {
          suffix,
          template: 'ok.XXX',
          tmpdir: root,
        });
      });
      const escapeName: string = unique('escape');
      await expectInvalid(sb, { template: `../${escapeName}.XXX`, tmpdir: root });
      await expectInvalid(sb, { template: path.join(outside, 'abs.XXX'), tmpdir: root });
      expect(await fs.readdir(outside)).toEqual([]);
      expect(await pathExists(path.join(path.dirname(root), `${escapeName}.000`))).toBe(false);
    },
  ],
  [
    'mktemp hardening',
    'does not rename a file over an existing suffix target',
    async ({ root, sb }): Promise<void> => {
      await seed(root, { [namedKey171]: 'keep' });
      await expect(
        runMktemp(sb, {
          suffix: '.suf',
          template: 'x.XXX',
          tmpdir: root,
        }),
      ).rejects.toMatchObject({ code: 'exists' });
      expect(await read(root, 'x.000.suf')).toBe('keep');
      expect(await pathExists(path.join(root, 'x.000'))).toBe(false);
    },
  ],
  [
    'mktemp hardening',
    'does not rename a directory over an existing suffix target',
    async ({ root, sb }): Promise<void> => {
      const target: string = path.join(root, 'd.000.suf');
      await fs.mkdir(target);
      await fs.writeFile(path.join(target, 'keep'), 'keep');
      await expect(
        runMktemp(sb, {
          directory: true,
          suffix: '.suf',
          template: 'd.XXX',
          tmpdir: root,
        }),
      ).rejects.toMatchObject({ code: 'exists' });
      expect(await read(root, 'd.000.suf/keep')).toBe('keep');
    },
  ],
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
