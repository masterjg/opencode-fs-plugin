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
import {
  FIVE,
  FOUR,
  ONE,
  SIX,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import {
  modeOf,
  read,
  seed,
  unique,
} from './fs-mutation-support-fixtures.js';
import { pathExists, type RunSpecResult } from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { describeJsonScenarios } from './fs-mutation-support-scenario-table.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expectRequested } from './fs-mutation-support-asserts.js';
import { installMutationRuntime } from './fs-mutation-support-runtime.js';
import { OCTAL_700 } from '../../src/core/numbers-base.js';
import { runtimeRoots } from '../setup-runtime.js';
import { withProperty } from '../values.js';

aroundEach(installMutationRuntime);

const suffixSource: string = `/escape|..\\escape|.|..|a${String.fromCharCode(ZERO)}b`;
const escapingSuffixes: readonly string[] = suffixSource.split('|');

const Q1: unknown = [
  {
    name: 'resolves a relative tmpdir inside the sandbox',
    run: ZERO,
    title: 'mktemp hardening',
  },
  {
    name: 'uses the default template when it is omitted',
    run: ONE,
    title: 'mktemp hardening',
  },
  {
    name: 'uses the trusted OS tmpdir when tmpdir is omitted',
    run: TWO,
    title: 'mktemp hardening',
  },
  {
    name: 'creates private temporary directories with explicit modes',
    run: THREE,
    title: 'mktemp hardening',
  },
  {
    name: 'rejects escaping template and suffix components without writing',
    run: FOUR,
    title: 'mktemp hardening',
  },
  {
    name: 'does not rename a file over an existing suffix target',
    run: FIVE,
    title: 'mktemp hardening',
  },
  {
    name: 'does not rename a directory over an existing suffix target',
    run: SIX,
    title: 'mktemp hardening',
  },
];

describeJsonScenarios(Q1, [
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
    const hasExternal: boolean = result.requests.some(
      (request: DeepReadonly<{ action: string }>): boolean => request.action === 'external_directory',
    );
    expect(hasExternal).toBe(false);
  },
  async function defaultTemplate({ root, sb }): Promise<void> {
    const created: string = await expectCreated(
      await runMktemp(sb, { tmpdir: root }),
      path.join(root, 'tmp.0000000000'),
    );
    expect(await pathExists(created)).toBe(true);
  },
  async (context): Promise<void> => {
    const template: string = `${unique('opencode-fs')}.XXXXXX`;
    const result: RunSpecResult<unknown> = await runMktemp(context.sb, { template });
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
  async (context): Promise<void> => {
    const { root, sb } = context;
    const input = { ...{ directory: true, template: 'd.XXX' }, ...{ tmpdir: root } };
    const created: string = output(await runMktemp(sb, input));
    expect(await modeOf(path.dirname(created), path.basename(created))).toBe(OCTAL_700);
  },
  async ({
    root,
    outside,
    sb,
  }): Promise<void> => {
    await eachSequential(escapingSuffixes, async (suffix: string): Promise<void> => {
      await expectInvalid([sb, { ...{ suffix, template: 'ok.XXX' }, ...{ tmpdir: root } }]);
    });
    const escapeName: string = unique('escape');
    await expectInvalid([sb, { template: `../${escapeName}.XXX`, tmpdir: root }]);
    await expectInvalid([sb, { template: path.join(outside, 'abs.XXX'), tmpdir: root }]);
    expect(await fs.readdir(outside)).toEqual([]);
    expect(await pathExists(path.join(path.dirname(root), `${escapeName}.000`))).toBe(false);
  },
  async function existingFileTarget({ root, sb }): Promise<void> {
    await seed(root, { ...withProperty('x.000.suf', 'keep') });
    const input = { ...{ suffix: '.suf', template: 'x.XXX' }, ...{ tmpdir: root } };
    const request: Promise<RunSpecResult<unknown>> = runMktemp(sb, input);
    await expect(request).rejects.toMatchObject({ code: 'exists' });
    expect(await read(root, 'x.000.suf')).toBe('keep');
    const leftover: string = path.join(root, 'x.000');
    expect(await pathExists(leftover)).toBe(false);
  },
  async ({ root, sb }): Promise<void> => {
    const target: string = path.join(root, 'd.000.suf');
    await fs.mkdir(target);
    await fs.writeFile(path.join(target, 'keep'), 'keep');
    const input = { ...{ directory: true, suffix: '.suf' }, ...{ template: 'd.XXX', tmpdir: root } };
    const request: Promise<RunSpecResult<unknown>> = runMktemp(sb, input);
    await expect(request).rejects.toMatchObject({ code: 'exists' });
    expect(await read(root, 'd.000.suf/keep')).toBe('keep');
  },
]);
