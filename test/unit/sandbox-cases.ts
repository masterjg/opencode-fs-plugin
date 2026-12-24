import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  checkProbes,
  requireCode,
  type SandboxCase,
} from './sandbox-case-common.js';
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
import { type ResolvedTarget, Sandbox } from '../../src/core/sandbox.js';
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
    await checkProbes([
      [async (): Promise<unknown> => await sb.lstat(name), 'not-found'],
      [async (): Promise<unknown> => await sb.stat(name), 'not-found'],
      [async (): Promise<unknown> => await sb.resolveFollow(name), 'not-found'],
    ]);
  },
  async [namedKey126](): Promise<void> {
    const sb: Sandbox = (await makeSandbox()).sb;
    const root: string = sb.root;
    const loop: string = `${root}/loop`;
    await fs.symlink('loop', loop);
    const file: string = path.join(root, 'plain.txt');
    await fs.writeFile(file, 'x');
    await checkProbes([
      [async (): Promise<unknown> => await sb.resolveFollow('loop/inner'), 'access'],
      [async (): Promise<unknown> => await sb.resolveExisting('loop/inner'), 'access'],
      [async (): Promise<unknown> => await sb.resolveForWrite('loop/inner'), 'access'],
      [async (): Promise<unknown> => await sb.stat(path.join(root, 'loop/inner')), 'access'],
      [async (): Promise<unknown> => await sb.exists(path.join(root, 'loop/inner')), 'access'],
      [async (): Promise<unknown> => await sb.readdir(file), 'not-found'],
    ]);
  },
  [namedKey133]: async (): Promise<void> => {
    const { sb }: { sb: Sandbox } = await makeSandbox();
    await requireCode(sb.resolveExisting('.'), 'outside');
    await requireCode(sb.resolveExisting('missing'), 'not-found');
  },
  [namedKey134]: async function rejectsEmptyAndNulPaths(): Promise<void> {
    const { sb } = await makeSandbox();
    await requireCode(sb.resolveForCreate(''), 'empty');
    await requireCode(sb.resolveForCreate('a\0b'), 'invalid');
    await requireCode(sb.resolveExisting(''), 'empty');
  },
  [namedKey135]: async (): Promise<void> => await requireCode(Sandbox.create(''), 'empty'),
};
