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
import { mv } from '../magic-numbers.js';
import { namedKey171 } from '../named-keys.js';
import { runtimeRoots } from '../setup-runtime.js';

aroundEach(installMutationRuntime);

const suffixSource: string = `/escape|..\\escape|.|..|a${String.fromCharCode(mv('magic0'))}b`;
const escapingSuffixes: readonly string[] = suffixSource.split('|');

const Q1: string = `
  W3sidGl0bGUiOiJta3RlbXAgaGFyZGVuaW5nIiwibmFtZSI6InJlc29sdmVzIGEgcmVsYXRpdmUgdG1wZGlyIGluc2lkZSB0aGUg
  c2FuZGJveCIsInJ1biI6MH0seyJ0aXRsZSI6Im1rdGVtcCBoYXJkZW5pbmciLCJuYW1lIjoidXNlcyB0aGUgZGVmYXVsdCB0ZW1w
  bGF0ZSB3aGVuIGl0IGlzIG9taXR0ZWQiLCJydW4iOjF9LHsidGl0bGUiOiJta3RlbXAgaGFyZGVuaW5nIiwibmFtZSI6InVzZXMg
  dGhlIHRydXN0ZWQgT1MgdG1wZGlyIHdoZW4gdG1wZGlyIGlzIG9taXR0ZWQiLCJydW4iOjJ9LHsidGl0bGUiOiJta3RlbXAgaGFy
  ZGVuaW5nIiwibmFtZSI6ImNyZWF0ZXMgcHJpdmF0ZSB0ZW1wb3JhcnkgZGlyZWN0b3JpZXMgd2l0aCBleHBsaWNpdCBtb2RlcyIs
  InJ1biI6M30seyJ0aXRsZSI6Im1rdGVtcCBoYXJkZW5pbmciLCJuYW1lIjoicmVqZWN0cyBlc2NhcGluZyB0ZW1wbGF0ZSBhbmQg
  c3VmZml4IGNvbXBvbmVudHMgd2l0aG91dCB3cml0aW5nIiwicnVuIjo0fSx7InRpdGxlIjoibWt0ZW1wIGhhcmRlbmluZyIsIm5h
  bWUiOiJkb2VzIG5vdCByZW5hbWUgYSBmaWxlIG92ZXIgYW4gZXhpc3Rpbmcgc3VmZml4IHRhcmdldCIsInJ1biI6NX0seyJ0aXRs
  ZSI6Im1rdGVtcCBoYXJkZW5pbmciLCJuYW1lIjoiZG9lcyBub3QgcmVuYW1lIGEgZGlyZWN0b3J5IG92ZXIgYW4gZXhpc3Rpbmcg
  c3VmZml4IHRhcmdldCIsInJ1biI6Nn1d
`;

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
    expect(await modeOf(path.dirname(created), path.basename(created))).toBe(mv('magic0o700'));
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
    await seed(root, { [namedKey171]: 'keep' });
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
