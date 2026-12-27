import { expect, it } from 'vitest';
import { CommTool } from '@/tools/comm-tool.js';
import { CompareCommLines } from '@/tools/comm/compare-comm-lines.js';
import { textToolSupport } from '@support/tools/text-b/text-tool-support.js';
import { THREE } from '@/core/support/numbers/three.js';
import { TWO } from '@/core/support/numbers/two.js';
import { ZERO } from '@/core/support/numbers/zero.js';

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
    expect(result.metadata).toEqual({ lines: THREE });
    expect(permission.requests).toHaveLength(TWO);
    const entries = permission.requests.at(ZERO);
    expect(entries?.at(ZERO)?.boundary).toBe(`${fixture.root}/left.txt`);
    expect(tool.description).toBeTypeOf('string');
    expect(tool.name).toBe('comm');
    expect(tool.mutates).toBe(false);
    expect(tool.pipeable).toBe(false);
    expect(tool.schema.type).toBe('object');
  });
});
