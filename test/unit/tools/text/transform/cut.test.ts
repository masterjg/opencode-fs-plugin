import { expect, it } from 'vitest';
import type { Input as CutInput } from '@/tools/text/transform/cut/input.js';
import { LineSelector as CutLineSelector } from '@/tools/text/transform/cut/line-selector.js';
import { RangeParser as CutRangeParser } from '@/tools/text/transform/cut/range-parser.js';
import { CutTool } from '@/tools/text/transform/cut-tool.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import type { Ro } from '@/core/readonly/ro.js';
import { toolFixtureSupport as textToolSupport } from '@support/tools/text/tool-fixture-support.js';
import { UnicodeTextUtilities } from '@/core/unicode-text-utilities.js';

const BEFORE_FIRST_FIELD = 0;

const EXPECTED_SINGLE_LINE_COUNT = 1;

const FIFTH_FIELD = 5;

const FIRST_CHARACTER = 1;

const FIRST_FIELD = 1;

const MATCHED_LINE_COUNT = 2;

const SECOND_BYTE = 2;

const SECOND_CHARACTER = 2;

const SECOND_FIELD = 2;

const SEVENTH_FIELD = 7;

const THIRD_FIELD = 3;

/**
 * Builds a cut line record without a trailing newline.
 *
 * @param text The text input.
 * @returns The resulting value.
 */
const cutLine = (text: string): { readonly newline: boolean; readonly text: string } => ({
  newline: false,
  text,
});

/**
 * Creates a line selector wired with shared regex groups.
 *
 * @returns The resulting value.
 */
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
    { end: FIRST_FIELD, start: FIRST_FIELD },
    { end: FIFTH_FIELD, start: THIRD_FIELD },
    { end: Number.POSITIVE_INFINITY, start: SEVENTH_FIELD },
  ]);
  expect(parser.parse(',1,,')).toEqual([{ end: FIRST_FIELD, start: FIRST_FIELD }]);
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
      { end: FIRST_FIELD, start: FIRST_FIELD },
      { end: THIRD_FIELD, start: THIRD_FIELD },
    ],
    {},
  )).toBe('a\tc');
  expect(selector.cutLine(
    cutLine('a,b,c'),
    'fields',
    [{ end: SECOND_FIELD, start: SECOND_FIELD }],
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
    [{ end: FIRST_FIELD, start: FIRST_FIELD }],
    { onlyDelimited: true },
  )).toEqual([]);
  expect(selector.cutLine(
    cutLine('a,b'),
    'fields',
    [{ end: FIRST_FIELD, start: FIRST_FIELD }],
    { delimiter: ',', onlyDelimited: true },
  )).toBe('a');
});

it('cuts characters and bytes and ignores ranges before the first position', (): void => {
  const selector = makeSelector();
  expect(selector.cutLine(
    cutLine('abcd'),
    'chars',
    [{ end: SECOND_CHARACTER, start: FIRST_CHARACTER }],
    {},
  )).toBe('ab');
  expect(selector.cutLine(
    cutLine('ab'),
    'bytes',
    [{ end: SECOND_BYTE, start: SECOND_BYTE }],
    {},
  )).toBe('b');
  expect(selector.cutLine(
    cutLine('a\tb'),
    'fields',
    [{ end: BEFORE_FIRST_FIELD, start: BEFORE_FIRST_FIELD }],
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
    expect(fileResult.metadata).toEqual({ lines: EXPECTED_SINGLE_LINE_COUNT });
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
    expect(result.metadata).toEqual({ lines: MATCHED_LINE_COUNT });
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

it('rejects cut without a single valid mode and without input', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    const invalidInputs: readonly Ro<CutInput>[] = [
      {},
      { fields: '1' },
      { bytes: '1', fields: '1' },
    ];
    await Promise.all(invalidInputs.map(
      async (input: Ro<CutInput>): Promise<void> => await expect(
        textToolSupport.invoke(
          new CutTool(),
          fixture,
          input,
        ),
      ).rejects.toMatchObject({ code: 'invalid' }),
    ));
  });
});
