import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { aroundEach, expect } from 'vitest';
import type { BeforeHook, CheckHook } from '../json-cases.js';
import { expectDenied, expectRequested } from './fs-mutation-support-asserts.js';
import {
  kindOf,
  outsideOf,
  read,
  seed,
  seeded,
  setup,
} from './fs-mutation-support-fixtures.js';
import { namedKey131, namedKey96 } from '../named-keys.js';
import { cpTool } from '../../src/tools/cp.js';
import { defineJsonSuite } from './edge-suite.js';
import { installMutationRuntime } from './fs-mutation-support-runtime.js';
import { mv } from '../magic-numbers.js';
import { pathExists } from '../helpers.js';
import { runnerFor } from './edge-support.js';

aroundEach(installMutationRuntime);

type RequestShape = Readonly<{ action: string; resources: readonly string[] }>;

const isCpRequest = (request: RequestShape, target: string): boolean => request.action === 'fs_cp'
  && request.resources.includes(target);

const Q1: string = `
  eyJ0aXRsZSI6ImNwIGRlc3RpbmF0aW9uIGhhcmRlbmluZyIsImNhc2VzIjpbeyJpbnB1dCI6eyJkZXN0aW5hdGlvbiI6Imxpbmsi
  LCJzb3VyY2VzIjpbInNyYyJdfSwibmFtZSI6ImZvbGxvd3MgYW4gaW50ZXJuYWwgZGVzdGluYXRpb24gc3ltbGluayB3aXRob3V0
  IHJlcGxhY2luZyB0aGUgbGluayIsInRvb2wiOiJjcCIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6MH0sImNoZWNrIjp7
  IiRjaGVjayI6MH0sImZpbGUiOnsiY29udGVudCI6Im5ldyIsInBhdGgiOiJ0YXJnZXQifX19LHsiaW5wdXQiOnsiYXJjaGl2ZSI6
  dHJ1ZSwiZGVzdGluYXRpb24iOiJleGlzdGluZyIsIm5vQ2xvYmJlciI6dHJ1ZSwic291cmNlcyI6WyJsaW5rIl19LCJuYW1lIjoi
  c2tpcHMgYW4gZXhpc3RpbmcgZGVzdGluYXRpb24gd2l0aCBhcmNoaXZlIG5vQ2xvYmJlciIsInRvb2wiOiJjcCIsImV4cGVjdCI6
  eyJiZWZvcmUiOnsiJGJlZm9yZSI6MX0sImNoZWNrIjp7IiRjaGVjayI6MX0sImZpbGUiOnsiY29udGVudCI6ImtlZXAiLCJwYXRo
  IjoiZXhpc3RpbmcifSwibWV0YWRhdGEiOnsiY29waWVkIjp7IiR2YWx1ZSI6MH19fX0seyJpbnB1dCI6eyJhcmNoaXZlIjp0cnVl
  LCJkZXN0aW5hdGlvbiI6ImxpbmsyIiwic291cmNlcyI6WyJsaW5rIl19LCJuYW1lIjoicmVwbGFjZXMgYW4gaW50ZXJuYWwgZGVz
  dGluYXRpb24gc3ltbGluayB3aXRob3V0IHRvdWNoaW5nIGl0cyBvdXRzaWRlIHJlZmVyZW50IiwidG9vbCI6ImNwIiwiZXhwZWN0
  Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjoyfSwiY2hlY2siOnsiJGNoZWNrIjoyfSwiZmlsZSI6eyJjb250ZW50IjoidGFyZ2V0Iiwi
  cGF0aCI6InRhcmdldCJ9LCJzeW1saW5rIjp7InBhdGgiOiJsaW5rMiIsInRhcmdldCI6InRhcmdldCJ9fX0seyJpbnB1dCI6eyJk
  ZXN0aW5hdGlvbiI6Im5ldyIsIm5vQ2xvYmJlciI6dHJ1ZSwic291cmNlcyI6WyJzcmMiXX0sIm5hbWUiOiJzdGlsbCBjcmVhdGVz
  IGEgbWlzc2luZyBkZXN0aW5hdGlvbiB1bmRlciBub0Nsb2JiZXIiLCJ0b29sIjoiY3AiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRi
  ZWZvcmUiOjN9LCJmaWxlIjp7ImNvbnRlbnQiOiJzcmMiLCJwYXRoIjoibmV3In19fSx7ImlucHV0Ijp7ImFyY2hpdmUiOnRydWUs
  ImRlc3RpbmF0aW9uIjoiY29weSIsInNvdXJjZXMiOlsiZGFuZ2xpbmciXX0sIm5hbWUiOiJjb3BpZXMgYSBkYW5nbGluZyBhcmNo
  aXZlZCBzeW1saW5rIHdpdGhvdXQgYSByZWZlcmVudCBjaGVjayIsInRvb2wiOiJjcCIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJl
  Zm9yZSI6NH0sImNoZWNrIjp7IiRjaGVjayI6M30sInN5bWxpbmsiOnsicGF0aCI6ImNvcHkiLCJ0YXJnZXQiOiJtaXNzaW5nLXRh
  cmdldCJ9fX0seyJpbnB1dCI6eyJkZXN0aW5hdGlvbiI6ImRhbmdsaW5nIiwibm9DbG9iYmVyIjp0cnVlLCJzb3VyY2VzIjpbInNy
  YyJdfSwibmFtZSI6ImRvZXMgbm90IGNyZWF0ZSBhIG5vQ2xvYmJlciBkZXN0aW5hdGlvbidzIGRhbmdsaW5nIHN5bWxpbmsgcmVm
  ZXJlbnQiLCJ0b29sIjoiY3AiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjV9LCJjaGVjayI6eyIkY2hlY2siOjR9LCJt
  ZXRhZGF0YSI6eyJjb3BpZWQiOnsiJHZhbHVlIjowfX19fSx7ImlucHV0Ijp7ImRlc3RpbmF0aW9uIjoiZGFuZ2xpbmciLCJzb3Vy
  Y2VzIjpbInNyYyJdfSwibmFtZSI6ImdhdGVzIGFuZCB3cml0ZXMgYSBkYW5nbGluZyBkZXN0aW5hdGlvbiBzeW1saW5rIHRhcmdl
  dCBvdXRzaWRlIiwidG9vbCI6ImNwIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjo2fSwiY2hlY2siOnsiJGNoZWNrIjo1
  fX19XX0=
`;

const beforeHooks: readonly BeforeHook[] = [
  seeded({
    ...{ link: { symlink: 'target' }, [namedKey96]: { symlink: 'real-dir' } },
    ...{ [namedKey131]: null, src: 'new' },
    target: 'old',
  }),
  seeded({ ...{ existing: 'keep', link: { symlink: 'target' } }, target: 'target' }),
  async function outsideVictim({ root }): Promise<void> {
    const victim: string = path.join(outsideOf(root), 'victim');
    await fs.writeFile(victim, 'victim');
    await seed(root, {
      ...{ link: { symlink: 'target' }, link2: { symlink: victim } },
      target: 'target',
    });
  },
  seeded({ src: 'src' }),
  seeded({ dangling: { symlink: 'missing-target' } }),
  async ({ root }): Promise<void> => {
    await seed(root, { dangling: { symlink: path.join(outsideOf(root), 'created.txt') }, src: 'src' });
  },
  async function governedDangling({ root, sb }): Promise<void> {
    await seed(root, { dangling: { symlink: path.join(outsideOf(root), 'created.txt') }, src: 'made' });
    await expectDenied({
      input: { destination: 'dangling', sources: ['src'] },
      sb,
      spec: cpTool,
    });
    expect(await pathExists(path.join(outsideOf(root), 'created.txt'))).toBe(false);
  },
];

const checkKind = (name: string, kind: string): CheckHook => async (result, { root }): Promise<void> => {
  expect(result).toBeDefined();
  expect(await kindOf(root, name)).toBe(kind);
};

const runCp = runnerFor(cpTool);

const checkDirLink: CheckHook = async (result, { root, sb }): Promise<void> => {
  const link: string = path.join(root, 'link');
  expect(await fs.readlink(link)).toBe('target');
  expect(await kindOf(root, 'link')).toBe('symlink');
  await runCp(sb, { destination: 'dir-link', sources: ['src'] });
  expect(await read(root, 'real-dir/src')).toBe('new');
  expect(result).toBeDefined();
};

const checkOutsideVictim = async (result: unknown, { root }: { readonly root: string }): Promise<void> => {
  expect(result).toBeDefined();
  expect(await read(outsideOf(root), 'victim')).toBe('victim');
};

const checkOutsideGone = async (
  result: unknown,
  { root }: { readonly root: string },
): Promise<void> => {
  const outside: string = outsideOf(root);
  expect(await kindOf(root, 'dangling')).toBe('symlink');
  expect(await pathExists(path.join(outside, 'created.txt'))).toBe(false);
  expect(result).toBeDefined();
};

const checkGovernedDangling: CheckHook = async (result, { root }): Promise<void> => {
  const outside: string = outsideOf(root);
  const target: string = path.join(outside, 'created.txt');
  expect(await read(outside, 'created.txt')).toBe('made');
  expect(await kindOf(root, 'dangling')).toBe('symlink');
  expectRequested(
    result,
    'external_directory',
    [`${outside}/*`],
  );
  expect(
    result.requests.some(
      (request: RequestShape): boolean => isCpRequest(request, target),
    ),
  ).toBe(true);
};

const checkHooks: readonly CheckHook[] = [
  checkDirLink,
  checkKind('existing', 'file'),
  checkOutsideVictim,
  checkKind('dangling', 'symlink'),
  checkOutsideGone,
  checkGovernedDangling,
];

defineJsonSuite(Q1, {
  ...{ before: beforeHooks, check: checkHooks },
  ...{ setup, values: [mv('magic0')] },
});
