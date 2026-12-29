import { expect, it } from 'vitest';
import { CommTool } from '@/tools/text/compare/comm-tool.js';
import { CompareCommLines } from '@/tools/text/compare/comm/compare-comm-lines.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';

const MERGED_LINE_COUNT = 3;
const REQUESTED_PATH_COUNT = 2;

it('merges comm columns with default and custom suppression options', (): void => {
  const merger = new CompareCommLines();
  const rows = { left: ['a', 'c'], right: ['b', 'c'] };
  expect(merger.merge(rows, {})).toEqual([
    'a',
    '\tb',
    '\t\tc',
  ]);
  expect(merger.merge(rows, { outputDelimiter: ':' })).toEqual([
    'a',
    ':b',
    '::c',
  ]);
  expect(merger.merge(rows, { suppress1: true })).toEqual(['b', '\tc']);
  expect(merger.merge(rows, { suppress2: true })).toEqual(['a', '\tc']);
  expect(merger.merge(rows, { suppress3: true })).toEqual(['a', '\tb']);
  expect(merger.merge({ left: ['a'], right: [] }, {})).toEqual(['a']);
  expect(merger.merge({ left: [], right: ['a'] }, {})).toEqual(['\ta']);
  expect(merger.merge({ left: ['b'], right: ['a'] }, {})).toEqual(['\ta', 'b']);
  expect(merger.merge({ left: [], right: [] }, {})).toEqual([]);
});

it('merges comm files and authorizes both paths', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx, permission): Promise<void> => {
    await fixture.write('left.txt', 'a\nc\n');
    await fixture.write('right.txt', 'b\nc\n');
    const tool = new CommTool();
    const result = await textToolSupport.run(tool, ctx, {
      left: 'left.txt',
      right: 'right.txt',
    });
    expect(textToolSupport.text(result)).toBe('a\n\tb\n\t\tc\n');
    expect(result.metadata).toEqual({ lines: MERGED_LINE_COUNT });
    expect(permission.requests).toHaveLength(REQUESTED_PATH_COUNT);
    const entries = permission.requests.at(SequenceIndexes.first);
    expect(entries?.at(SequenceIndexes.first)?.boundary).toBe(`${fixture.root}/left.txt`);
    toolMetadataSupport.assert(
      tool,
      'comm',
      false,
      false,
    );
  });
});
