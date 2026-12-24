import * as path from 'node:path';
import type {
  BeforeHook,
  CheckHook,
} from '../json-cases.js';
import {
  cpioRun,
  setup,
  treeArchive,
} from './batch1-archive-support.js';
import {
  defineBatchSuite,
  expectSymlink,
  repeatHooks,
} from './batch1-suite.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import type { RunSpecResult } from '../helpers.js';

const Q1: string = `
  eyJ0aXRsZSI6ImFyY2hpdmUgdG9vbHMiLCJjYXNlcyI6W3siaW5wdXQiOnsiYXJjaGl2ZSI6InRyZWUuY3BpbyIsIm1vZGUiOiJj
  cmVhdGUiLCJwYXRocyI6WyJ0cmVlIl0sInZlcmJvc2UiOnRydWV9LCJuYW1lIjoiY3BpbyBjcmVhdGVzLCBsaXN0cyBhbmQgZXh0
  cmFjdHMgdHJlZXM6IGNyZWF0ZSIsInRvb2wiOiJjcGlvIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjowfSwic3Rkb3V0
  Q29udGFpbnMiOiJ0cmVlL2EifX0seyJpbnB1dCI6eyJhcmNoaXZlIjoidHJlZS5jcGlvIiwibW9kZSI6Imxpc3QifSwibmFtZSI6
  ImNwaW8gY3JlYXRlcywgbGlzdHMgYW5kIGV4dHJhY3RzIHRyZWVzOiBsaXN0IiwidG9vbCI6ImNwaW8iLCJleHBlY3QiOnsiYmVm
  b3JlIjp7IiRiZWZvcmUiOjF9LCJzdGRvdXRDb250YWlucyI6InRyZWUvc3ViL2IifX0seyJpbnB1dCI6eyJhcmNoaXZlIjoidHJl
  ZS5jcGlvIiwiZGlyZWN0b3J5Ijoib3V0IiwibW9kZSI6ImV4dHJhY3QifSwibmFtZSI6ImNwaW8gY3JlYXRlcywgbGlzdHMgYW5k
  IGV4dHJhY3RzIHRyZWVzOiBleHRyYWN0IiwidG9vbCI6ImNwaW8iLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjJ9LCJj
  aGVjayI6eyIkY2hlY2siOjB9LCJmaWxlIjp7ImNvbnRlbnQiOiJhXG4iLCJwYXRoIjoib3V0L3RyZWUvYSJ9fX0seyJpbnB1dCI6
  eyJhcmNoaXZlIjoidHJlZS5jcGlvIiwibWVtYmVycyI6WyJ0cmVlL2EiXSwibW9kZSI6Imxpc3QifSwibmFtZSI6ImNwaW8gY3Jl
  YXRlcywgbGlzdHMgYW5kIGV4dHJhY3RzIHRyZWVzOiBmaWx0ZXJlZCBsaXN0IiwidG9vbCI6ImNwaW8iLCJleHBlY3QiOnsiYmVm
  b3JlIjp7IiRiZWZvcmUiOjN9LCJzdGRvdXRFcXVhbHMiOiJ0cmVlL2FcbiJ9fSx7ImlucHV0Ijp7ImFyY2hpdmUiOiJzdHJlYW0u
  Y3BpbyIsImlucHV0IjoiaGVsbG8iLCJtZW1iZXIiOiJoZWxsby50eHQiLCJtb2RlIjoiY3JlYXRlIiwidmVyYm9zZSI6dHJ1ZX0s
  Im5hbWUiOiJjcGlvIGFjY2VwdHMgc3RyZWFtIGlucHV0IGFuZCByZWplY3RzIHVuc2FmZSBvciBjb3JydXB0IGFyY2hpdmVzOiBj
  cmVhdGUgZnJvbSBpbnB1dCIsInRvb2wiOiJjcGlvIiwiZXhwZWN0Ijp7InN0ZG91dENvbnRhaW5zIjoiaGVsbG8udHh0In19LHsi
  aW5wdXQiOnsiYXJjaGl2ZSI6InN0cmVhbS5jcGlvIiwibW9kZSI6Imxpc3QifSwibmFtZSI6ImNwaW8gYWNjZXB0cyBzdHJlYW0g
  aW5wdXQgYW5kIHJlamVjdHMgdW5zYWZlIG9yIGNvcnJ1cHQgYXJjaGl2ZXM6IGxpc3Qgc3RyZWFtIiwidG9vbCI6ImNwaW8iLCJl
  eHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjR9LCJzdGRvdXRFcXVhbHMiOiJoZWxsby50eHRcbiJ9fSx7ImlucHV0Ijp7ImFy
  Y2hpdmUiOiJiYWQuY3BpbyIsIm1vZGUiOiJjcmVhdGUifSwibmFtZSI6ImNwaW8gYWNjZXB0cyBzdHJlYW0gaW5wdXQgYW5kIHJl
  amVjdHMgdW5zYWZlIG9yIGNvcnJ1cHQgYXJjaGl2ZXM6IG1pc3Npbmcgc291cmNlIiwidG9vbCI6ImNwaW8iLCJleHBlY3QiOiJp
  bnZhbGlkIn0seyJpbnB1dCI6eyJhcmNoaXZlIjoiYmFkLmNwaW8iLCJpbnB1dCI6IngiLCJtZW1iZXIiOiIuLi9ldmlsIiwibW9k
  ZSI6ImNyZWF0ZSJ9LCJuYW1lIjoiY3BpbyBhY2NlcHRzIHN0cmVhbSBpbnB1dCBhbmQgcmVqZWN0cyB1bnNhZmUgb3IgY29ycnVw
  dCBhcmNoaXZlczogdW5zYWZlIG1lbWJlciIsInRvb2wiOiJjcGlvIiwiZXhwZWN0IjoiYXJjaGl2ZSJ9XX0=
`;
const streamArchive = async ({ sb }: DeepReadonly<CaseContext>): Promise<void> => {
  const req: Record<string, unknown> = { ...{ archive: 'stream.cpio', input: 'hello' } };
  req.member = 'hello.txt';
  req.mode = 'create';
  await cpioRun(sb, req);
};
const Q1B: readonly BeforeHook[] = [...repeatHooks(treeArchive, mv('magic4')), streamArchive];
const Q1C: readonly CheckHook[] = [
  async (result: DeepReadonly<RunSpecResult<never>>, { root }): Promise<void> => {
    expect(result.result.metadata.extracted).toBeGreaterThan(mv('magic0'));
    await expectSymlink(path.join(root, 'out/tree/link'));
  },
];
defineBatchSuite(Q1, { ...{ before: Q1B, check: Q1C }, ...{ setup } });
