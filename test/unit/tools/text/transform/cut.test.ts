import { expect, it } from 'vitest';
import { LineSelector as CutLineSelector } from '@/tools/text/transform/cut/line-selector.js';
import { RangeParser as CutRangeParser } from '@/tools/text/transform/cut/range-parser.js';
import { CutTool } from '@/tools/text/transform/cut-tool.js';
import { FIVE } from '@/core/support/numbers/digits/five.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { SEVEN } from '@/core/support/numbers/digits/seven.js';
import { toolFixtureSupport as textToolSupport } from '@support/tools/text/tool-fixture-support.js';
import { THREE } from '@/core/support/numbers/digits/three.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { UnicodeTextUtilities } from '@/core/support/unicode-text-utilities.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const cutLine = (text: string): { readonly newline: boolean; readonly text: string } => ({
  newline: false,
  text,
});

const makeSelector = (): CutLineSelector => new CutLineSelector(
  new UnicodeTextUtilities(new NamedRegexGroups()),
);

it('exposes cut tool metadata and schema', (): void => {
  const tool = new CutTool();
  expect(tool.name).toBe('cut');
  expect(tool.mutates).toBe(false);
  expect(tool.pipeable).toBe('filter');
  expect(tool.description).toContain('`cut` semantics');
  expect(tool.schema).toBeDefined();
});

it('parses cut ranges and rejects invalid lists and bounds', (): void => {
  const parser = new CutRangeParser(new NamedRegexGroups());
  expect(parser.parse('1,3-5,7-')).toEqual([
    { end: ONE, start: ONE },
    { end: FIVE, start: THREE },
    { end: Number.POSITIVE_INFINITY, start: SEVEN },
  ]);
  expect(parser.parse(',1,,')).toEqual([{ end: ONE, start: ONE }]);
  expect(() => parser.parse(',')).toThrow('Invalid field list: ,');
  expect(() => parser.parse('x')).toThrow('Invalid field list: x');
  expect(() => parser.parse('0')).toThrow('Invalid field range: 0');
  expect(() => parser.parse('3-1')).toThrow('Invalid field range: 3-1');
});

it('cuts fields with complements and custom delimiters', (): void => {
  const selector = makeSelector();
  expect(selector.cutLine(
    cutLine('a\tb\tc'),
    'fields',
    [
      { end: ONE, start: ONE },
      { end: THREE, start: THREE },
    ],
    {},
  )).toBe('a\tc');
  expect(selector.cutLine(
    cutLine('a,b,c'),
    'fields',
    [{ end: TWO, start: TWO }],
    {
      complement: true,
      delimiter: ',',
      outputDelimiter: '-',
    },
  )).toBe('a-c');
});

it('cuts only delimited lines and suppresses unseparated input', (): void => {
  const selector = makeSelector();
  expect(selector.cutLine(
    cutLine('abc'),
    'fields',
    [{ end: ONE, start: ONE }],
    { onlyDelimited: true },
  )).toEqual([]);
  expect(selector.cutLine(
    cutLine('a,b'),
    'fields',
    [{ end: ONE, start: ONE }],
    { delimiter: ',', onlyDelimited: true },
  )).toBe('a');
});

it('cuts characters and bytes and ignores ranges before the first position', (): void => {
  const selector = makeSelector();
  expect(selector.cutLine(
    cutLine('abcd'),
    'chars',
    [{ end: TWO, start: ONE }],
    {},
  )).toBe('ab');
  expect(selector.cutLine(
    cutLine('ab'),
    'bytes',
    [{ end: TWO, start: TWO }],
    {},
  )).toBe('b');
  expect(selector.cutLine(
    cutLine('a\tb'),
    'fields',
    [{ end: ZERO, start: ZERO }],
    {},
  )).toBe('');
});

it('cuts fields from files and characters or bytes from stdin', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await fixture.write('data.tsv', 'a\tb\tc');
    const tool = new CutTool();
    const fileResult = await textToolSupport.invoke(tool, fixture, {
      fields: '1,3',
      paths: ['data.tsv'],
    });
    expect(textToolSupport.text(fileResult)).toBe('a\tc\n');
    expect(fileResult.metadata).toEqual({ lines: ONE });
    const charsResult = await textToolSupport.invoke(tool, fixture, {
      characters: '1-2',
    }, { stdin: textToolSupport.stdin(fixture, 'abcd') });
    expect(textToolSupport.text(charsResult)).toBe('ab\n');
  });
});

it('suppresses lines without delimiters under onlyDelimited', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await fixture.write('data.txt', 'a,b\nplain\nc,d\n');
    const result = await textToolSupport.invoke(new CutTool(), fixture, {
      delimiter: ',',
      fields: '1',
      onlyDelimited: true,
      paths: ['data.txt'],
    });
    expect(textToolSupport.text(result)).toBe('a\nc\n');
    expect(result.metadata).toEqual({ lines: TWO });
  });
});

it('cuts bytes from stdin', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    const result = await textToolSupport.invoke(new CutTool(), fixture, {
      bytes: '2',
    }, { stdin: textToolSupport.stdin(fixture, 'abc') });
    expect(textToolSupport.text(result)).toBe('b\n');
  });
});

it('rejects cut without a mode and without input', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await expect(textToolSupport.invoke(
      new CutTool(),
      fixture,
      {},
    ))
      .rejects.toMatchObject({ code: 'invalid' });
    await expect(textToolSupport.invoke(
      new CutTool(),
      fixture,
      { fields: '1' },
    )).rejects.toMatchObject({ code: 'invalid' });
  });
});
