import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  makeOutside,
  makeSandbox,
} from '../helpers.js';
import {
  namedKey138,
  namedKey139,
  namedKey140,
  namedKey141,
  namedKey161,
} from '../named-keys.js';
import {
  requireCode,
  type SandboxCase,
} from './sandbox-case-common.js';
import type { ResolvedTarget, Sandbox } from '../../src/core/sandbox.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import type { Dirent } from 'node:fs';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import { runtimeRoots } from '../setup-runtime.js';

export const CASES_B: Readonly<Record<string, SandboxCase>> = {
  [namedKey138]: async (): Promise<void> => {
    const fixture = await makeSandbox();
    const link: string = path.join(fixture.root, 'broken');
    await fs.symlink(path.join(fixture.root, 'missing'), link);
    await requireCode(fixture.sb.resolveFollow('broken'), 'not-found');
    expect(await fixture.sb.exists(link)).toBe(true);
  },
  [namedKey139]: async function resolvesCreateTargets(): Promise<void> {
    const pair: { root: string; sb: Sandbox } = await makeSandbox();
    const target: ResolvedTarget = await pair.sb.resolveForCreate('build/nested');
    expect(target.full).toBe(path.join(pair.root, 'build/nested'));
    expect(target.outside).toBe(false);
    expect(pair.sb.resource(target.full)).toBe('build/nested');
    expect(pair.sb.resource(pair.sb.root)).toBe('.');
  },
  [namedKey140]: async (): Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox } = await makeSandbox();
    const link: string = path.join(root, 'filelink');
    const outside: { dir: string; file: string } = await makeOutside();
    runtimeRoots().push(outside.dir);
    await fs.symlink(outside.file, link);
    const target: ResolvedTarget = await sb.resolveExisting('filelink');
    expect(target.full).toBe(link);
    expect(target.outside).toBe(false);
    const followed: ResolvedTarget = await sb.resolveFollow('filelink');
    expect(followed.full).toBe(outside.file);
    expect(followed.outside).toBe(true);
  },
  [namedKey141]: async (): Promise<void> => {
    const pair = await makeSandbox();
    const parent: ResolvedTarget = await pair.sb.resolveParent('a/b/c');
    expect(parent.full).toBe(path.join(pair.root, 'a/b'));
    expect(parent.outside).toBe(false);
  },
  async [namedKey161](): Promise<void> {
    const pair: { root: string; sb: Sandbox } = await makeSandbox();
    const file: string = path.join(pair.root, 'a.txt');
    await fs.writeFile(file, 'hello');
    expect((await pair.sb.lstat(file)).isFile()).toBe(true);
    expect((await pair.sb.stat(file)).size).toBe(mv('magic5'));
    expect((await pair.sb.readdir(pair.root)).map((entry: DeepReadonly<Dirent>): string => entry.name)).toContain(
      'a.txt',
    );
    expect(await pair.sb.exists(file)).toBe(true);
    expect(await pair.sb.exists(path.join(pair.root, 'no'))).toBe(false);
    expect(pair.sb.boundaryFor(file, 'file')).toBe(pair.root);
    expect(pair.sb.boundaryFor(pair.root, 'directory')).toBe(pair.root);
  },
};
