import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CheckFn,
  type Hook,
  MOVED,
  seed,
  shmSetup,
  TRASH_DATA,
} from './edge-support.js';
import { runtimeEnv, runtimeRoots } from '../setup-runtime.js';
import { defineJsonSuite } from './edge-suite.js';
import { expect } from 'vitest';
import { pathExists } from '../helpers.js';

const moveHook: Hook = async ({ root }): Promise<void> => {
  runtimeRoots().push(MOVED);
  await fs.rm(MOVED, { force: true });
  await seed(root, { alpha: 'a' });
};

const trashHook: Hook = async (context): Promise<void> => {
  runtimeRoots().push(TRASH_DATA);
  await fs.rm(TRASH_DATA, { force: true, recursive: true });
  runtimeEnv().XDG_DATA_HOME = TRASH_DATA;
  await seed(context.root, { alpha: 'a' });
};

const movedCheck: CheckFn = async (result, { root }): Promise<void> => {
  expect(result).toBeDefined();
  expect(await pathExists(path.join(root, 'alpha'))).toBe(false);
  expect(await fs.readFile(MOVED, 'utf8')).toBe('a');
  await fs.rm(MOVED, { force: true });
};

/** Cross-device table. */
const Q1: string = `
  eyJ0aXRsZSI6Im12IGFuZCB0cmFzaCBjcm9zcy1kZXZpY2UgcGF0aHMiLCJjYXNlcyI6W3siaW5wdXQiOnsiZGVzdGluYXRpb24i
  OnsiJHZhbHVlIjowfSwic291cmNlcyI6WyJhbHBoYSJdfSwibmFtZSI6ImZhbGxzIGJhY2sgdG8gY29weS1hbmQtcmVtb3ZlIGFj
  cm9zcyBmaWxlc3lzdGVtcyIsInRvb2wiOiJtdiIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6MH0sImNoZWNrIjp7IiRj
  aGVjayI6MH19fSx7ImlucHV0Ijp7InBhdGhzIjpbImFscGhhIl19LCJuYW1lIjoicmVwb3J0cyBjcm9zcy1kZXZpY2UgdHJhc2gg
  ZmFpbHVyZXMiLCJ0b29sIjoidHJhc2giLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjF9LCJlcnJvciI6ImNyb3NzLWRl
  dmljZSJ9fV19
`;
defineJsonSuite(Q1, {
  ...{ before: [moveHook, trashHook], check: [movedCheck] },
  ...{ setup: shmSetup, values: [MOVED] },
});
