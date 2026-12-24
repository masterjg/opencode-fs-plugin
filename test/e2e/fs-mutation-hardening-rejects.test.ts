import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { aroundEach, expect } from 'vitest';
import {
  intactReferent,
  sameContents,
  symlinkTarget,
  victimSurvives,
} from './fs-mutation-support-asserts.js';
import {
  kindOf,
  modeOf,
  type MutationRun,
  read,
  seed,
  seeded,
} from './fs-mutation-support-fixtures.js';
import {
  namedKey150,
  namedKey152,
  namedKey155,
  namedKey91,
  namedKey92,
  namedKey93,
} from '../named-keys.js';
import { defineRejectSuite } from './fs-mutation-support-tables.js';
import { installMutationRuntime } from './fs-mutation-support-runtime.js';
import { mv } from '../magic-numbers.js';
import { pathExists } from '../helpers.js';

aroundEach(installMutationRuntime);

const Q1: string = `
  eyJ0aXRsZSI6ImNwIGRlc3RpbmF0aW9uIGhhcmRlbmluZyIsInJvd3MiOlt7ImJlZm9yZSI6MCwiY29kZSI6ImludmFsaWQiLCJp
  bnB1dCI6eyJkZXN0aW5hdGlvbiI6ImRlc3QiLCJyZWN1cnNpdmUiOnRydWUsInNvdXJjZXMiOlsic3JjIl19LCJuYW1lIjoiZmFp
  bHMgY2xvc2VkIG9uIGFuIGV4aXN0aW5nIHN5bWxpbmsgaW5zaWRlIGEgcmVjdXJzaXZlIGRlc3RpbmF0aW9uIiwic3BlYyI6ImNw
  IiwidmVyaWZ5IjowfSx7ImJlZm9yZSI6MSwiY29kZSI6ImludmFsaWQiLCJpbnB1dCI6eyJkZXN0aW5hdGlvbiI6ImRlc3QiLCJy
  ZWN1cnNpdmUiOnRydWUsInNvdXJjZXMiOlsic3JjIl19LCJuYW1lIjoiZmFpbHMgY2xvc2VkIG9uIGFuIGV4aXN0aW5nIGZpbGUg
  c3ltbGluayBpbnNpZGUgYSByZWN1cnNpdmUgZGVzdGluYXRpb24iLCJzcGVjIjoiY3AiLCJ2ZXJpZnkiOjF9LHsiYmVmb3JlIjoy
  LCJjb2RlIjoiaW52YWxpZCIsImlucHV0Ijp7ImRlc3RpbmF0aW9uIjoiZGVzdCIsInJlY3Vyc2l2ZSI6dHJ1ZSwic291cmNlcyI6
  WyJzcmMiXX0sIm5hbWUiOiJyZWplY3RzIGEgaGFyZC1saW5rIGFsaWFzIG5lc3RlZCBpbnNpZGUgYSByZWN1cnNpdmUgZGVzdGlu
  YXRpb24iLCJzcGVjIjoiY3AiLCJ2ZXJpZnkiOjJ9LHsiYmVmb3JlIjozLCJjb2RlIjoiaW52YWxpZCIsImlucHV0Ijp7ImFyY2hp
  dmUiOnRydWUsImRlc3RpbmF0aW9uIjoibGluayIsInNvdXJjZXMiOlsibGluayJdfSwibmFtZSI6InJlamVjdHMgYW4gYXJjaGl2
  ZWQgc3ltbGluayBjb3BpZWQgb250byBpdHNlbGYiLCJzcGVjIjoiY3AiLCJ2ZXJpZnkiOjN9LHsiYmVmb3JlIjo0LCJjb2RlIjoi
  aW52YWxpZCIsImlucHV0Ijp7ImFyY2hpdmUiOnRydWUsImRlc3RpbmF0aW9uIjoidGFyZ2V0Iiwic291cmNlcyI6WyJsaW5rIl19
  LCJuYW1lIjoicmVqZWN0cyBjb3B5aW5nIGFuIGFyY2hpdmVkIHN5bWxpbmsgb250byBpdHMgcmVmZXJlbnQiLCJzcGVjIjoiY3Ai
  LCJ2ZXJpZnkiOjR9LHsiYmVmb3JlIjo1LCJpbnB1dCI6eyJkZXN0aW5hdGlvbiI6ImxpbmsiLCJzb3VyY2VzIjpbInNyYyJdfSwi
  bmFtZSI6ImRlbmllcyBhbiBvdXRzaWRlIHRhcmdldCByZWFjaGVkIHRocm91Z2ggYSBkZXN0aW5hdGlvbiBzeW1saW5rIiwib3B0
  aW9ucyI6eyJkZW55Ijp0cnVlfSwic3BlYyI6ImNwIiwidGhyb3dzIjoicGVybWlzc2lvbiBkZW5pZWQgYnkgdGVzdCIsInZlcmlm
  eSI6NX0seyJiZWZvcmUiOjYsImNvZGUiOiJpbyIsImlucHV0Ijp7ImRlc3RpbmF0aW9uIjoibG9vcCIsInNvdXJjZXMiOlsic3Jj
  Il19LCJuYW1lIjoicmVqZWN0cyBhIGRlc3RpbmF0aW9uIHN5bWxpbmsgbG9vcCB3aXRob3V0IHdyaXRpbmciLCJzcGVjIjoiY3Ai
  LCJ2ZXJpZnkiOjZ9LHsiYmVmb3JlIjo3LCJjb2RlIjoiaW52YWxpZCIsImlucHV0Ijp7ImRlc3RpbmF0aW9uIjoiYmV0YSIsInNv
  dXJjZXMiOlsiYWxwaGEiXX0sIm5hbWUiOiJyZWplY3RzIGEgaGFyZC1saW5rIGFsaWFzIG9mIHRoZSBzb3VyY2UgYmVmb3JlIHdy
  aXRpbmciLCJzcGVjIjoiY3AiLCJ2ZXJpZnkiOjd9XX0=
`;

const beforeHooks: readonly MutationRun[] = [
  async function chmodOutside(context): Promise<void> {
    const { root, outside } = context;
    const victim: string = path.join(outside, 'victim');
    await fs.writeFile(victim, 'outside');
    await fs.chmod(outside, mv('magic0o750'));
    await fs.chmod(victim, mv('magic0o640'));
    await seed(root, {
      ...{ [namedKey91]: null, [namedKey93]: { symlink: outside } },
      ...{ [namedKey152]: null, [namedKey155]: 'inside' },
    });
  },
  async ({ root, outside }): Promise<void> => {
    const victim: string = path.join(outside, 'victim');
    await fs.writeFile(victim, 'outside');
    await seed(root, {
      ...{ [namedKey91]: null, [namedKey92]: { symlink: victim } },
      ...{ [namedKey150]: 'inside', src: null },
    });
  },
  seeded({ ...{ [namedKey91]: null, [namedKey92]: { hardlink: 'src/a' } }, ...{ [namedKey150]: 'safe', src: null } }),
  seeded({ link: { symlink: 'target' }, target: 'target' }),
  seeded({ link: { symlink: 'target' }, target: 'keep' }),
  async function outsideLink({ root, outside }): Promise<void> {
    const victim: string = path.join(outside, 'victim');
    await fs.writeFile(victim, 'original');
    await seed(root, { link: { symlink: victim }, src: 'replacement' });
  },
  seeded({ loop: { symlink: 'loop' }, src: 'src' }),
  seeded({ alpha: 'safe', beta: { hardlink: 'alpha' } }),
];

const verifyHooks: readonly MutationRun[] = [
  async (context): Promise<void> => {
    const { root, outside } = context;
    expect(await read(outside, 'victim')).toBe('outside');
    expect(await modeOf(outside, 'victim')).toBe(mv('magic0o640'));
    expect(await modeOf(outside, '')).toBe(mv('magic0o750'));
    expect(await read(root, 'src/sub/file')).toBe('inside');
    expect(await pathExists(path.join(outside, 'file'))).toBe(false);
  },
  victimSurvives,
  sameContents({ [namedKey92]: 'safe', [namedKey150]: 'safe' }),
  symlinkTarget('link', 'target'),
  intactReferent,
  async ({ root, outside }): Promise<void> => {
    expect(await kindOf(root, 'link')).toBe('symlink');
    expect(await read(outside, 'victim')).toBe('original');
  },
  sameContents({ src: 'src' }),
  sameContents({ alpha: 'safe', beta: 'safe' }),
];

defineRejectSuite([Q1, { before: beforeHooks, verify: verifyHooks }]);
