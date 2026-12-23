import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  magic0,
  magic1,
} from '../magic-numbers.js';
import {
  makeOutside,
  makeRoot,
  makeSandbox,
} from '../helpers.js';
import {
  namedKey116,
  namedKey124,
  namedKey125,
  namedKey126,
  namedKey133,
  namedKey134,
  namedKey135,
  namedKey78,
  namedKey88,
  namedKey95,
} from '../named-keys.js';
import {
  requireCode,
  type SandboxCase,
} from './sandbox-case-common.js';
import { type ResolvedTarget, Sandbox } from '../../src/core/sandbox.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { FsError } from '../../src/core/errors.js';
import { runtimeRoots } from '../setup-runtime.js';

export const CASES_A: Readonly<Record<string, SandboxCase>> = {
  async [namedKey78](): Promise<void> {
    const { sb } = await makeSandbox();
    const stops: readonly string[] = [
      sb.root,
      path.dirname(sb.root),
      '/',
      '/etc',
    ];
    for (const target of stops) {
      expect((): void => sb.assertSafeToDelete(target)).toThrow(FsError);
    }
    expect((): void => sb.assertSafeToDelete(path.join(sb.root, 'ok'))).not.toThrow();
  },
  async [namedKey88](): Promise<void> {
    const root: string = await makeRoot();
    runtimeRoots().push(root);
    const sb: Sandbox = await Sandbox.create(root);
    const nested: ResolvedTarget = await sb.resolveForCreate('a/b/c/d');
    const expected: string = path.join(root, 'a/b/c/d');
    expect(nested.outside).toBe(false);
    expect(nested.full).toBe(expected);
  },
  async [namedKey95](): Promise<void> {
    const pair = await makeSandbox();
    const outside: { dir: string; file: string } = await makeOutside();
    runtimeRoots().push(outside.dir);
    await fs.symlink(
      outside.dir,
      path.join(pair.root, 'somedir'),
      'dir',
    );
    const lexical: ResolvedTarget = await pair.sb.resolveForCreate(path.join(
      '..',
      path.basename(outside.dir),
      'new',
    ));
    expect(lexical.outside).toBe(true);
    const viaLink: ResolvedTarget = await pair.sb.resolveForCreate('somedir/new');
    expect(viaLink.outside).toBe(true);
    expect(viaLink.full).toBe(path.join(outside.dir, 'new'));
  },
  async [namedKey116](): Promise<void> {
    const missing: string = path.join(await makeRoot(), 'missing');
    runtimeRoots().push(missing);
    const lexical: Sandbox = await Sandbox.create(missing);
    expect(lexical.root).toBe(missing);
  },
  [namedKey124]: async (): Promise<void> => {
    const root: string = await makeRoot();
    runtimeRoots().push(root);
    const sb: Sandbox = await Sandbox.create(root);
    const dangling: string = path.join(root, 'dangling');
    await fs.symlink(path.join(root, 'missing'), dangling);
    await requireCode(sb.resolveParent('dangling/x'), 'not-found');
    const loop: string = path.join(root, 'loop');
    await fs.symlink('loop', loop);
    await requireCode(sb.resolveForCreate('loop/sub/x'), 'access');
    const absent: string = path.join('/', `fs-plugin-absent-${process.pid}`);
    const absentSandbox: Sandbox = await Sandbox.create(absent);
    const target: ResolvedTarget = await absentSandbox.resolveForCreate('a');
    expect(target.full).toBe(path.join(absent, 'a'));
    expect(target.outside).toBe(true);
  },
  [namedKey125]: async (): Promise<void> => {
    const { sb }: { sb: Sandbox } = await makeSandbox();
    const name: string = path.join(sb.root, 'nope');
    const probes: readonly { code: string; probe: () => Promise<unknown> }[] = [
      { code: 'not-found', probe: async (): Promise<unknown> => await sb.lstat(name) },
      { code: 'not-found', probe: async (): Promise<unknown> => await sb.stat(name) },
      { code: 'not-found', probe: async (): Promise<unknown> => await sb.resolveFollow(name) },
    ];
    await eachSequential(probes, async (row): Promise<void> => {
      await requireCode(row.probe(), row.code);
    });
  },
  async [namedKey126](): Promise<void> {
    const sb: Sandbox = (await makeSandbox()).sb;
    const root: string = sb.root;
    const loop: string = `${root}/loop`;
    await fs.symlink('loop', loop);
    const file: string = path.join(root, 'plain.txt');
    await fs.writeFile(file, 'x');
    const failures: readonly [() => Promise<unknown>, string][] = [
      [async (): Promise<unknown> => await sb.resolveFollow('loop/inner'), 'access'],
      [async (): Promise<unknown> => await sb.resolveExisting('loop/inner'), 'access'],
      [async (): Promise<unknown> => await sb.resolveForWrite('loop/inner'), 'access'],
      [async (): Promise<unknown> => await sb.stat(path.join(root, 'loop/inner')), 'access'],
      [async (): Promise<unknown> => await sb.exists(path.join(root, 'loop/inner')), 'access'],
      [async (): Promise<unknown> => await sb.readdir(file), 'not-found'],
    ];
    await eachSequential(failures, async ([failure, code]): Promise<void> => {
      await requireCode(failure(), code);
    });
  },
  async [namedKey133](): Promise<void> {
    const { sb }: { sb: Sandbox } = await makeSandbox();
    const refusals: readonly (readonly [() => Promise<ResolvedTarget>, string])[] = [
      [async (): Promise<ResolvedTarget> => await sb.resolveExisting('.'), 'outside'],
      [async (): Promise<ResolvedTarget> => await sb.resolveExisting('missing'), 'not-found'],
    ];
    await eachSequential(refusals, async (refusal): Promise<void> => {
      await requireCode(refusal[magic0](), refusal[magic1]);
    });
  },
  [namedKey134]: async function rejectsEmptyAndNulPaths(): Promise<void> {
    const { sb } = await makeSandbox();
    const attempts: readonly { code: string; run: () => Promise<ResolvedTarget> }[] = [
      { code: 'empty', run: async (): Promise<ResolvedTarget> => await sb.resolveForCreate('') },
      { code: 'invalid', run: async (): Promise<ResolvedTarget> => await sb.resolveForCreate('a\0b') },
      { code: 'empty', run: async (): Promise<ResolvedTarget> => await sb.resolveExisting('') },
    ];
    await eachSequential(attempts, async ({ run, code }): Promise<void> => {
      await requireCode(run(), code);
    });
  },
  [namedKey135]: async (): Promise<void> => {
    const empty: Promise<Sandbox> = Sandbox.create('');
    await requireCode(empty, 'empty');
  },
};
