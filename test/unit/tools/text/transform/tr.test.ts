import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import { toolFixtureSupport as textToolSupport } from '@support/tools/text/tool-fixture-support.js';
import { SetParser as TrSetParser } from '@/tools/text/transform/tr/set-parser.js';
import { TextTranslator as TrTextTranslator } from '@/tools/text/transform/tr/text-translator.js';
import { TrTool } from '@/tools/text/transform/tr-tool.js';
import { UnicodeTextUtilities } from '@/core/unicode-text-utilities.js';

const COMPLEMENT_LENGTH = 254;

/**
 * Creates a translator wired with shared Unicode helpers.
 *
 * @returns The resulting value.
 */
const makeTranslator = (): TrTextTranslator => new TrTextTranslator(
  new UnicodeTextUtilities(new NamedRegexGroups()),
);

it('exposes tr tool metadata and schema', (): void => {
  const tool = new TrTool();
  expect(tool.name).toBe('tr');
  expect(tool.mutates).toBe(false);
  expect(tool.pipeable).toBe('filter');
  expect(tool.description).toContain('`tr` semantics');
  expect(tool.schema).toBeDefined();
});

it('expands tr escapes and ranges', (): void => {
  const parser = new TrSetParser();
  expect(parser.expand('\\n\\t\\r\\q')).toEqual([
    '\n',
    '\t',
    '\r',
    'q',
  ]);
  expect(parser.expand('a-c')).toEqual([
    'a',
    'b',
    'c',
  ]);
  expect(parser.expand('abc')).toEqual([
    'a',
    'b',
    'c',
  ]);
  expect(parser.expand('a-')).toEqual(['a', '-']);
  expect(parser.expand('')).toEqual([]);
});

it('expands tr character classes and complements', (): void => {
  const parser = new TrSetParser();
  expect(parser.expand('[:digit:]').join('')).toBe('0123456789');
  expect(parser.expand('[:alpha:]').join('')).toBe(
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',
  );
  expect(parser.expand('[:lower:]').join('')).toBe('abcdefghijklmnopqrstuvwxyz');
  expect(parser.expand('[:upper:]').join('')).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  const spaces = parser.expand('[:space:]');
  expect(spaces.at(SequenceIndexes.first)).toBe('\t');
  expect(spaces.at(SequenceIndexes.previous)).toBe(' ');
  expect(parser.complement(['a', 'b'])).toHaveLength(COMPLEMENT_LENGTH);
  expect(parser.complement(['a', 'b'])).not.toContain('a');
});

it('rejects invalid tr sets', (): void => {
  const parser = new TrSetParser();
  expect(() => parser.expand('a\\')).toThrow('trailing escape in set.');
  expect(() => parser.expand('z-a')).toThrow('invalid set range.');
  expect(() => parser.expand('[:bogus:]')).toThrow('Unknown character class: bogus');
  expect(() => parser.expand('[:alpha')).toThrow('unterminated character class.');
});

it('translates and deletes tr characters', (): void => {
  const translator = makeTranslator();
  expect(translator.translate(
    'abc',
    ['a', 'b'],
    ['x', 'y'],
    { set1: 'ab' },
  )).toBe('xyc');
  expect(translator.translate(
    'abc',
    ['a', 'b'],
    [],
    { delete: true, set1: 'ab' },
  )).toBe('c');
  expect(translator.translate(
    'abc',
    ['a'],
    [],
    { set1: 'a' },
  )).toBe('abc');
});

it('squeezes repeated tr characters only from the source set', (): void => {
  const translator = makeTranslator();
  expect(translator.translate(
    'xx',
    [],
    [],
    { set1: '', squeeze: true },
  )).toBe('xx');
  expect(translator.translate(
    'xa',
    ['a'],
    ['x'],
    { set1: 'a', squeeze: true },
  )).toBe('x');
  expect(translator.translate(
    'ab',
    ['a', 'b'],
    ['x', 'y'],
    { set1: 'a', squeeze: true },
  )).toBe('xy');
  expect(translator.translate(
    'aa',
    ['a'],
    ['x'],
    { set1: 'a', squeeze: false },
  )).toBe('xx');
});

it('translates tr files with replacement sets', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await fixture.write('letters.txt', 'abc');
    const result = await textToolSupport.invoke(new TrTool(), fixture, {
      paths: ['letters.txt'],
      set1: 'a-c',
      set2: 'x-z',
    });
    expect(textToolSupport.text(result)).toBe('xyz\n');
    expect(result.metadata).toEqual({ lines: CollectionSizes.single });
  });
});

it('deletes tr stdin characters using a complemented set', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    const result = await textToolSupport.invoke(new TrTool(), fixture, {
      complement: true,
      delete: true,
      set1: 'a',
    }, { stdin: textToolSupport.stdin(fixture, 'abc') });
    expect(textToolSupport.text(result)).toBe('a\n');
  });
});

it('rejects tr with set1 only and no delete or squeeze mode', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await textToolSupport.rejects(
      new TrTool(),
      fixture,
      { set1: 'x' },
      'invalid',
      { stdin: textToolSupport.stdin(fixture, 'xyz') },
    );
  });
});

it('rejects tr without files or stdin', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await expect(textToolSupport.invoke(
      new TrTool(),
      fixture,
      { set1: 'a' },
    ))
      .rejects.toMatchObject({ code: 'invalid' });
  });
});
