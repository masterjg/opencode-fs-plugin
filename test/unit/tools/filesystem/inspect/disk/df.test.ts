import { expect, it } from 'vitest';
import type { Input as DfInput } from '@/tools/filesystem/inspect/df/input.js';
import { dfSupport } from '@support/tools/filesystem/df-support.js';
import { errorSupport } from '@support/error-support.js';
import { ExitCodes } from '@/core/exit-codes.js';
import { resultCaseSupport } from '@support/tool/result-case-support.js';
import type { Ro } from '@/core/readonly/ro.js';

const MATCHING_PATH_COUNT = 2;

interface SpaceCase {
  readonly exitCode?: number;
  readonly input: Ro<DfInput>;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly text: string;
}

const SPACE_HEADER = 'Filesystem Size Used Avail Use% Mounted on\n';

const SPACE_CASES: readonly Ro<SpaceCase>[] = [
  {
    exitCode: ExitCodes.success,
    input: {},
    metadata: { paths: ['.'] },
    text: `${SPACE_HEADER}/dev/mock 1000 500 250 50% /\n`,
  },
  {
    input: { inodes: true, printType: true },
    text: 'Filesystem Type Inodes IUsed IFree IUse% Mounted on\n'
      + '/dev/mock ext4 1000 750 250 75% /\n',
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

it('lists every mount when all is requested without paths', async (): Promise<void> => {
  await dfSupport.withFixture(async (fixture): Promise<void> => {
    const result = await fixture.invoke({ all: true, printType: true });
    const output = fixture.text(result);
    expect(output).toContain('/dev/mock ext4 1000 500 250 50% /');
    expect(output).toContain('proc proc 1000 500 250 50% /proc');
    expect(output).toContain('sysfs sysfs 1000 500 250 50% /sys');
    expect(result.metadata).toEqual({ paths: [
      '/',
      '/proc',
      '/sys',
    ] });
    const explicit = await fixture.invoke({ all: true, paths: ['.'] });
    expect(fixture.text(explicit)).not.toContain('/proc');
    expect(explicit.metadata).toEqual({ paths: ['.'] });
  });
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
    expect(output).toContain('Filesystem Type Size Used Avail Use% Mounted on');
    expect(output).toContain('/dev/mock ext4 1000K 500K 250K 50% /');
    expect(output.match(/\/dev\/mock ext4 1000K 500K 250K 50% \//gu))
      .toHaveLength(MATCHING_PATH_COUNT);
    expect(result.metadata).toEqual({ paths: ['a.txt', 'b.txt'] });
  });
});

it('reports zero-capacity percentages with zero totals', async (): Promise<void> => {
  await dfSupport.withFixture(async (fixture): Promise<void> => {
    const space = await fixture.invoke({});
    expect(fixture.text(space)).toContain('/dev/mock 0 0 0 0% /');
    const inodes = await fixture.invoke({ inodes: true });
    expect(fixture.text(inodes)).toContain('/dev/mock 0 0 0 0% /');
  }, {
    /**
     * Implements the configured callback.
     *
     * @returns The resulting value.
     */
    statfs: async (): Promise<unknown> => await Promise.resolve(dfSupport.zeroStats),
  });
});

it('falls back to requested paths and magic names without mountinfo', async (): Promise<void> => {
  await dfSupport.withFixture(async (fixture): Promise<void> => {
    const result = await fixture.invoke({ paths: ['.'], printType: true });
    expect(fixture.text(result)).toContain('. ext4 1000 500 250 50% .');
  }, { readFile: errorSupport.failingFs('EACCES', 'mountinfo denied') });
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
