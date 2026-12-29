import * as path from 'node:path';
import type { Input as CpInput } from '@/tools/filesystem/create/cp/input.js';
import { CpTool } from '@/tools/filesystem/create/cp-tool.js';
import { it } from 'vitest';
import type { Ro } from '@/core/support/readonly/ro.js';
import { fixtureSupport as writeFixtureSupport } from '@support/tools/filesystem/write/fixture-support.js';
import { toolSupport as writeToolSupport } from '@support/tools/filesystem/write/tool-support.js';

interface RejectionCase {
  readonly code: string;
  readonly input: Ro<CpInput>;
}

const CASES: readonly Ro<RejectionCase>[] = [
  { code: 'invalid', input: { destination: 'out' } },
  { code: 'not-file', input: { destination: 'out', source: 'tree' } },
  { code: 'not-found', input: { destination: 'out', source: 'missing.txt' } },
  {
    code: 'not-directory',
    input: {
      destination: 'missing-dir',
      recursive: true,
      sources: ['alpha.txt', 'tree'],
    },
  },
  { code: 'invalid', input: { destination: 'alpha.txt', source: 'alpha.txt' } },
  { code: 'invalid', input: {
    destination: 'tree/inside',
    recursive: true,
    source: 'tree',
  } },
  { code: 'invalid', input: { destination: 'hard-dest.txt', source: 'hard-source.txt' } },
  {
    code: 'invalid',
    input: {
      dereference: false,
      destination: 'referent.txt',
      recursive: true,
      source: 'sym',
    },
  },
];

it('rejects invalid, missing, and conflicting cp sources', async (): Promise<void> => {
  await writeFixtureSupport.withAlpha(async (fixture): Promise<void> => {
    await fixture.mkdir('tree');
    await fixture.write('hard-source.txt', 'hard');
    await fixture.runtime.fs.link(
      path.join(fixture.root, 'hard-source.txt'),
      path.join(fixture.root, 'hard-dest.txt'),
    );
    await fixture.write('referent.txt', 'referent');
    await fixture.link('sym', 'referent.txt');
    const cp = writeToolSupport.bind(fixture, new CpTool());
    await Promise.all(CASES.map(async (item): Promise<void> => {
      await cp.rejects(item.input, item.code);
    }));
  });
});
