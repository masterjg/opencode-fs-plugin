import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { ExitCodes } from '@/core/support/exit-codes.js';
import type { Input as GrepInput } from '@/tools/search/grep/input.js';
import { grepSupport } from '@support/tools/search/grep-support.js';
import { GrepTool } from '@/tools/search/grep-tool.js';
import { resultCaseSupport } from '@support/tool/result-case-support.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const PAIRED_FILE_COUNT = 2;
const TWO_MATCH_LIMIT = 2;
const THREE_MATCH_LIMIT = 3;
const SINGLE_CONTEXT_LINE = 1;

interface SummaryCase {
  readonly exitCode?: number;
  readonly files: readonly (readonly [string, string])[];
  readonly input: Ro<GrepInput>;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly text: string;
}

const CASES: readonly Ro<SummaryCase>[] = [
  {
    files: [['main.txt', 'hit\nhit\nhit\n'], ['second.txt', 'none\n']],
    input: {
      count: true,
      maxCount: TWO_MATCH_LIMIT,
      paths: ['second.txt', 'main.txt'],
      pattern: 'hit',
    },
    metadata: { files: PAIRED_FILE_COUNT, matched: true },
    text: 'second.txt:0\nmain.txt:2\n',
  },
  {
    files: [['main.txt', 'hit\nhit\n']],
    input: {
      count: true,
      path: 'main.txt',
      pattern: 'hit',
    },
    metadata: { files: CollectionSizes.single, matched: true },
    text: '2\n',
  },
  {
    files: [['main.txt', 'hit\nhit\n'], ['second.txt', 'miss\n']],
    input: {
      filesWithMatches: true,
      paths: ['main.txt', 'second.txt'],
      pattern: 'hit',
    },
    metadata: { files: PAIRED_FILE_COUNT, matched: true },
    text: 'main.txt\n',
  },
  {
    files: [['main.txt', 'hit\nhit\n']],
    input: {
      maxCount: THREE_MATCH_LIMIT,
      path: 'main.txt',
      pattern: 'hit',
    },
    metadata: { files: CollectionSizes.single, matched: true },
    text: 'hit\nhit\n',
  },
  {
    files: [['ctx.txt', 'zero\nhit1\nhit2\nthree\n']],
    input: {
      context: SINGLE_CONTEXT_LINE,
      lineNumbers: true,
      path: 'ctx.txt',
      pattern: 'hit',
    },
    metadata: { files: CollectionSizes.single, matched: true },
    text: '1-zero\n2:hit1\n3-hit2\n4-three\n',
  },
  {
    files: [['ctx.txt', 'zero\nhit\nthree\n']],
    input: {
      after: SINGLE_CONTEXT_LINE,
      path: 'ctx.txt',
      pattern: 'hit',
    },
    text: 'hit\nthree\n',
  },
  {
    files: [['ctx.txt', 'zero\nhit\nthree\n']],
    input: {
      before: SINGLE_CONTEXT_LINE,
      path: 'ctx.txt',
      pattern: 'hit',
    },
    text: 'zero\nhit\n',
  },
  {
    exitCode: ExitCodes.failure,
    files: [['plain.txt', 'nothing\n']],
    input: { path: 'plain.txt', pattern: 'hit' },
    metadata: { files: CollectionSizes.single, matched: false },
    text: '',
  },
];

it('reports grep summary counts, file lists, context, and metadata', async (): Promise<void> => {
  await Promise.all(CASES.map(async (item): Promise<void> => await grepSupport.withGrepFixture(
    async (fixture): Promise<void> => {
      await grepSupport.writeFiles(fixture, item.files);
      const result = await grepSupport.invoke(
        new GrepTool(),
        fixture,
        item.input,
      );
      resultCaseSupport.verify(
        item,
        result,
        grepSupport.text,
      );
    },
  )));
});
it('reports files without matches', async (): Promise<void> => {
  await grepSupport.withGrepFixture(async (fixture): Promise<void> => {
    await grepSupport.writeFiles(fixture, [
      ['main.txt', 'hit\n'],
      ['second.txt', 'miss\n'],
    ]);
    const result = await grepSupport.invoke(new GrepTool(), fixture, {
      filesWithoutMatch: true,
      paths: ['main.txt', 'second.txt'],
      pattern: 'hit',
    });
    expect(grepSupport.text(result)).toBe('second.txt\n');
    expect(result.metadata).toEqual({ files: PAIRED_FILE_COUNT, matched: true });
  });
});
