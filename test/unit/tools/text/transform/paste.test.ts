import { expect, it } from 'vitest';
import { Digits } from '@/core/support/numbers/digits.js';
import { JoinPasteLines } from '@/tools/text/transform/paste/join-paste-lines.js';
import { PasteTool } from '@/tools/text/transform/paste-tool.js';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';

it('joins tables with delimiter cycles and missing cells', (): void => {
  const joiner = new JoinPasteLines();
  expect(joiner.buildRows(
    [['a', 'b'], ['x']],
    '\t',
    false,
  )).toEqual(['a\tx', 'b\t']);
  expect(joiner.buildRows(
    [
      ['a', 'b'],
      ['x', 'y'],
      ['m', 'n'],
    ],
    ';:',
    false,
  ))
    .toEqual(['a;x:m', 'b;y:n']);
});

it('filters empty serial tables and handles empty table lists', (): void => {
  const joiner = new JoinPasteLines();
  expect(joiner.buildRows(
    [
      ['a', 'b'],
      [],
      ['c'],
    ],
    '\t',
    true,
  )).toEqual(['a\tb', 'c']);
  expect(joiner.buildRows(
    [],
    '\t',
    false,
  )).toEqual([]);
  expect(joiner.buildRows(
    [['a']],
    ';:',
    true,
  )).toEqual(['a']);
});

it('merges file tables with custom delimiters and serial mode', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await fixture.write('a.txt', 'a\nb\n');
    await fixture.write('b.txt', 'x\n');
    const tool = new PasteTool();
    const merged = await textToolSupport.run(tool, ctx, {
      delimiters: ';',
      paths: ['a.txt', 'b.txt'],
    });
    expect(textToolSupport.text(merged)).toBe('a;x\nb;\n');
    expect(merged.metadata).toEqual({ rows: Digits.two });
    const serial = await textToolSupport.run(
      tool,
      ctx,
      { paths: ['a.txt', 'b.txt'], serial: true },
    );
    expect(textToolSupport.text(serial)).toBe('a\tb\nx\n');
  });
});

it('merges stdin tables with empty and missing delimiters', async (): Promise<void> => {
  await textToolSupport.withContextOnly(async (ctx): Promise<void> => {
    const tool = new PasteTool();
    const piped = await textToolSupport.run(
      tool,
      ctx,
      { delimiters: '' },
      textToolSupport.stdin('a\nb\n'),
    );
    expect(textToolSupport.text(piped)).toBe('a\nb\n');
    const fallback = await textToolSupport.run(
      tool,
      ctx,
      {},
      textToolSupport.stdin('z\n'),
    );
    expect(textToolSupport.text(fallback)).toBe('z\n');
    toolMetadataSupport.assert(
      tool,
      'paste',
      false,
      'source',
    );
  });
});
