import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { aroundEach, expect } from 'vitest';
import { installMutationRuntime, mutationState } from './fs-mutation-support-runtime.js';
import { intactReferent, sameContents } from './fs-mutation-support-asserts.js';
import {
  type MutationRun,
  read,
  seed,
  seeded,
  setup,
} from './fs-mutation-support-fixtures.js';
import {
  namedKey149,
  namedKey151,
  namedKey152,
  namedKey153,
  namedKey154,
  namedKey89,
  namedKey90,
  namedKey93,
  namedKey94,
} from '../named-keys.js';
import type { BeforeHook } from '../json-cases.js';
import { defineJsonSuite } from './edge-suite.js';
import { defineRejectSuite } from './fs-mutation-support-tables.js';
import { mv } from '../magic-numbers.js';
import { pathExists } from '../helpers.js';

aroundEach(installMutationRuntime);

const Q1: string = `
  eyJ0aXRsZSI6Im12IGRlc3RpbmF0aW9uIGhhcmRlbmluZyIsImNhc2VzIjpbeyJpbnB1dCI6eyJkZXN0aW5hdGlvbiI6Im1vdmVk
  Iiwic291cmNlcyI6WyJkYW5nbGluZyJdfSwibmFtZSI6Im1vdmVzIGEgZGFuZ2xpbmcgc3ltbGluayB3aXRob3V0IGEgcmVmZXJl
  bnQgY2hlY2siLCJ0b29sIjoibXYiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjB9LCJleGlzdHMiOlt7InBhdGgiOiJk
  YW5nbGluZyIsInZhbHVlIjpmYWxzZX1dLCJzeW1saW5rIjp7InBhdGgiOiJtb3ZlZCIsInRhcmdldCI6Im1pc3NpbmctdGFyZ2V0
  In19fSx7ImlucHV0Ijp7ImRlc3RpbmF0aW9uIjoiYmV0YSIsImZvcmNlIjp0cnVlLCJzb3VyY2VzIjpbImFscGhhIl19LCJuYW1l
  Ijoic3RpbGwgcmVwbGFjZXMgYW4gZXhpc3RpbmcgZmlsZSB3aXRoIGZvcmNlIiwidG9vbCI6Im12IiwiZXhwZWN0Ijp7ImJlZm9y
  ZSI6eyIkYmVmb3JlIjoxfSwiZXhpc3RzIjpbeyJwYXRoIjoiYWxwaGEiLCJ2YWx1ZSI6ZmFsc2V9XSwiZmlsZSI6eyJjb250ZW50
  IjoiYSIsInBhdGgiOiJiZXRhIn19fSx7ImlucHV0Ijp7ImRlc3RpbmF0aW9uIjoiZGVzdCIsInNvdXJjZXMiOlsic291cmNlIl19
  LCJuYW1lIjoiY29tcGxldGVzIGEgbW9ja2VkIGNyb3NzLWRldmljZSBtb3ZlIG9udG8gYSByZWd1bGFyIGRlc3RpbmF0aW9uIiwi
  dG9vbCI6Im12IiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjoyfSwiZXhpc3RzIjpbeyJwYXRoIjoic291cmNlIiwidmFs
  dWUiOmZhbHNlfV0sImZpbGUiOnsiY29udGVudCI6Im5ldyIsInBhdGgiOiJkZXN0In19fV19
`;

const casesBefore: readonly BeforeHook[] = [
  seeded({ dangling: { symlink: 'missing-target' } }),
  seeded({ alpha: 'a', beta: 'b' }),
  async function renameFailure({ root }): Promise<void> {
    mutationState().renameError = true;
    await seed(root, { dest: 'old', source: 'new' });
  },
];
defineJsonSuite(Q1, { before: casesBefore, setup });

const Q2: string = `
  eyJ0aXRsZSI6Im12IGRlc3RpbmF0aW9uIGhhcmRlbmluZyIsInJvd3MiOlt7ImJlZm9yZSI6MCwiY29kZSI6ImludmFsaWQiLCJp
  bnB1dCI6eyJkZXN0aW5hdGlvbiI6InRhcmdldCIsInNvdXJjZXMiOlsibGluayJdfSwibmFtZSI6InJlamVjdHMgbW92aW5nIGEg
  c3ltbGluayBvbnRvIGl0cyByZWZlcmVudCIsInNwZWMiOiJtdiIsInZlcmlmeSI6MH0seyJiZWZvcmUiOjEsImNvZGUiOiJub3Qt
  ZW1wdHkiLCJpbnB1dCI6eyJkZXN0aW5hdGlvbiI6ImRlc3QiLCJmb3JjZSI6dHJ1ZSwic291cmNlcyI6WyJzb3VyY2UiXX0sIm5h
  bWUiOiJmYWlscyBpbnN0ZWFkIG9mIGRlbGV0aW5nIGEgbm9uZW1wdHkgZGVzdGluYXRpb24gZGlyZWN0b3J5Iiwic3BlYyI6Im12
  IiwidmVyaWZ5IjoxfSx7ImJlZm9yZSI6MiwiY29kZSI6ImludmFsaWQiLCJpbnB1dCI6eyJkZXN0aW5hdGlvbiI6ImRlc3RsaW5r
  Iiwic291cmNlcyI6WyJzb3VyY2UiXX0sIm5hbWUiOiJyZWZ1c2VzIGEgY3Jvc3MtZGV2aWNlIG1vdmUgb250byBhIGRlc3RpbmF0
  aW9uIHN5bWxpbmsiLCJzcGVjIjoibXYiLCJ2ZXJpZnkiOjJ9LHsiYmVmb3JlIjozLCJjb2RlIjoiY3Jvc3MtZGV2aWNlIiwiaW5w
  dXQiOnsiZGVzdGluYXRpb24iOiJkZXN0Iiwibm9DbG9iYmVyIjp0cnVlLCJzb3VyY2VzIjpbInNvdXJjZSJdfSwibmFtZSI6Imtl
  ZXBzIHRoZSBzb3VyY2Ugd2hlbiBhIGNyb3NzLWRldmljZSBub0Nsb2JiZXIgZGVzdGluYXRpb24gYXBwZWFycyBkdXJpbmcgdGhl
  IG1vdmUiLCJzcGVjIjoibXYiLCJ2ZXJpZnkiOjN9LHsiYmVmb3JlIjo0LCJjb2RlIjoiY3Jvc3MtZGV2aWNlIiwiY29udGFpbnMi
  OiJwYXJ0aWFsIGRlc3RpbmF0aW9uIiwiaW5wdXQiOnsiZGVzdGluYXRpb24iOiJkZXN0Iiwic291cmNlcyI6WyJzcmMiXSwidXBk
  YXRlIjp0cnVlfSwibmFtZSI6ImtlZXBzIGEgc291cmNlIHdoZW4gYSBjcm9zcy1kZXZpY2UgdXBkYXRlIHNraXBzIGEgbmVzdGVk
  IGVudHJ5Iiwic3BlYyI6Im12IiwidmVyaWZ5Ijo0fSx7ImJlZm9yZSI6NSwiY29kZSI6ImludmFsaWQiLCJpbnB1dCI6eyJkZXN0
  aW5hdGlvbiI6InNyYy9tb3ZlZCIsInNvdXJjZXMiOlsic3JjIl19LCJuYW1lIjoicmVmdXNlcyBhIGRlc3RpbmF0aW9uIHVuZGVy
  IHRoZSBzb3VyY2UgZGlyZWN0b3J5IGJlZm9yZSBhbnkgZmFsbGJhY2siLCJzcGVjIjoibXYiLCJ2ZXJpZnkiOjV9XX0=
`;

/** Sets both timestamps for each relative path below a root. */
const stampTimes = async function stampTimes(root: string, relatives: readonly string[], time: number): Promise<void> {
  await Promise.all(relatives.map(async (relative: string): Promise<void> => {
    const date: Date = new Date(time);
    await fs.utimes(
      path.join(root, relative),
      date,
      date,
    );
  }));
};

const beforeHooks: readonly MutationRun[] = [
  seeded({ link: { symlink: 'target' }, target: 'keep' }),
  seeded({ ...{ [namedKey89]: null, [namedKey90]: 'keep' }, ...{ [namedKey149]: 'inside', source: null } }),
  async function symlinkDestination({ root, outside }): Promise<void> {
    mutationState().renameError = true;
    const victim: string = path.join(outside, 'victim');
    await fs.writeFile(victim, 'victim');
    await seed(root, { destlink: { symlink: victim }, source: 'source' });
  },
  async function racedDestination({ root }): Promise<void> {
    mutationState().renameError = true;
    mutationState().beforeRename = async (source: string, target: string): Promise<void> => {
      expect(source).toBeDefined();
      await fs.writeFile(target, 'raced');
    };
    await seed(root, { source: 'source' });
  },
  async function partialDestination({ root }): Promise<void> {
    await seed(root, {
      ...{ [namedKey93]: null, [namedKey94]: 'dest-a' },
      ...{ [namedKey152]: null, [namedKey153]: 'source-a' },
      ...{ [namedKey154]: 'source-b' },
    });
    const future: number = Date.now() + mv('magic120000');
    await stampTimes(
      root,
      [
        'dest/src/sub/a',
        'src',
        'src/sub',
      ],
      future,
    );
    mutationState().renameError = true;
  },
  async function destinationUnderSource({ root }): Promise<void> {
    mutationState().renameError = true;
    await seed(root, { [namedKey151]: 'keep', src: null });
  },
];

const verifyHooks: readonly MutationRun[] = [
  intactReferent,
  sameContents({ [namedKey90]: 'keep', [namedKey149]: 'inside' }),
  async function verifySymlinkCase({ root, outside }): Promise<void> {
    expect(await read(root, 'source')).toBe('source');
    expect(await read(outside, 'victim')).toBe('victim');
  },
  sameContents({ dest: 'raced', source: 'source' }),
  sameContents({ ...{ [namedKey94]: 'dest-a', [namedKey153]: 'source-a' }, ...{ [namedKey154]: 'source-b' } }),
  async function verifyNestedCase({ root }): Promise<void> {
    expect(await read(root, 'src/file')).toBe('keep');
    expect(await pathExists(path.join(root, 'src/moved'))).toBe(false);
  },
];

defineRejectSuite([Q2, { before: beforeHooks, verify: verifyHooks }]);
