import { expect, it } from 'vitest';
import type { DfInput } from '@/tools/df/df-input.js';
import { dfSupport } from '@support/tools/fs-read/df-support.js';
import { errorSupport } from '@support/error-support.js';
import { resultCaseSupport } from '@support/tool/result-case-support.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { ZERO } from '@/core/support/numbers/zero.js';

interface SpaceCase {
  readonly exitCode?: number;
  readonly input: Ro<DfInput>;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly text: string;
}

const SPACE_HEADER = 'Filesystem Size Used Avail Use% Mounted on\n';

const SPACE_CASES: readonly Ro<SpaceCase>[] = [
  {
    exitCode: ZERO,
    input: {},
    metadata: { paths: ['.'] },
    text: `${SPACE_HEADER}. 1000 500 250 50% .\n`,
  },
  {
    input: { inodes: true, printType: true },
    text: 'Type Filesystem Inodes IUsed IFree IUse% Mounted on\nef53 . 1000 750 250 75% .\n',
  },
  {
    input: { paths: [] },
    metadata: { paths: [] },
    text: SPACE_HEADER,
  },
];

it('reports space and inode usage with defaults and empty paths', async (): Promise<void> => {
  await Promise.all(SPACE_CASES.map(async (item): Promise<void> => await dfSupport.withFixture(
    async (fixture): Promise<void> => {
      const result = await fixture.invoke(item.input);
      resultCaseSupport.verify(
        item,
        result,
        fixture.text,
      );
    },
  )));
});

it('prints human sizes, types, and multiple paths', async (): Promise<void> => {
  await dfSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'a');
    await fixture.write('b.txt', 'b');
    const result = await fixture.invoke({
      human: true,
      paths: ['a.txt', 'b.txt'],
      printType: true,
    });
    const output = fixture.text(result);
    expect(output).toContain('Type Filesystem Size Used Avail Use% Mounted on');
    expect(output).toContain('ef53 a.txt 1000K 500K 250K 50% a.txt');
    expect(output).toContain('ef53 b.txt 1000K 500K 250K 50% b.txt');
    expect(result.metadata).toEqual({ paths: ['a.txt', 'b.txt'] });
  });
});

it('reports zero-capacity percentages with zero totals', async (): Promise<void> => {
  await dfSupport.withFixture(async (fixture): Promise<void> => {
    const space = await fixture.invoke({});
    expect(fixture.text(space)).toContain('. 0 0 0 0% .');
    const inodes = await fixture.invoke({ inodes: true });
    expect(fixture.text(inodes)).toContain('. 0 0 0 0% .');
  }, { statfs: async (): Promise<unknown> => await Promise.resolve(dfSupport.zeroStats) });
});

it('maps missing paths and statfs failures', async (): Promise<void> => {
  await dfSupport.withFixture(async (fixture): Promise<void> => {
    await expect(fixture.invoke({ paths: ['missing'] }))
      .rejects.toMatchObject({ code: 'not-found' });
  });
  await dfSupport.withFixture(async (fixture): Promise<void> => {
    await expect(fixture.invoke({ paths: ['.'] }))
      .rejects.toMatchObject({ code: 'access' });
  }, { statfs: errorSupport.failingFs('EACCES', 'statfs denied') });
});
