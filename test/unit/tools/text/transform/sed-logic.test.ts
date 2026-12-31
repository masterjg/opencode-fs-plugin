import { expect, it } from 'vitest';
import { ApplySedCommand } from '@/tools/text/transform/sed/apply-sed-command.js';
import { ParseSedScript } from '@/tools/text/transform/sed/parse-sed-script.js';

it('parses sed substitutions with escapes and flags', (): void => {
  const parser = new ParseSedScript();
  const plain = parser.parse('s/a/b/', false);
  expect(plain.global).toBe(false);
  expect(plain.print).toBe(false);
  expect(plain.pattern.source).toBe('a');
  expect(plain.replacement).toBe('b');
  expect(parser.parse('s/a/b', false).global).toBe(false);
  const flagged = parser.parse('s/a\\/b/c/gip', true);
  expect(flagged.global).toBe(true);
  expect(flagged.print).toBe(true);
  expect(flagged.pattern.ignoreCase).toBe(true);
  expect(parser.parse('s/a/b\\', false).pattern.source).toBe('a');
  expect(parser.parse('s/a/\\1&/', false).replacement).toContain('$1');
});

it('rejects unsupported and invalid sed expressions', (): void => {
  const parser = new ParseSedScript();
  expect(() => parser.parse('x/a/b/', false)).toThrow(/Unsupported sed expression/u);
  expect(() => parser.parse('s/a', false)).toThrow(/Unsupported sed expression/u);
  expect(() => parser.parse('sabc', false)).toThrow(/Invalid sed expression/u);
  expect(() => parser.parse('s/a/b/z', false)).toThrow(/Unsupported sed flag/u);
});

it('translates BRE patterns and honors extended regular expressions', (): void => {
  const parser = new ParseSedScript();
  const literal = parser.parse('s/foo|bar/X/', false);
  const literalPattern = new RegExp(literal.pattern.source, 'u');
  expect(literalPattern.test('foo|bar')).toBe(true);
  expect(literalPattern.test('foo')).toBe(false);
  const extended = parser.parse('s/foo|bar/X/', true);
  const extendedPattern = new RegExp(extended.pattern.source, 'u');
  expect(extendedPattern.test('foo')).toBe(true);
  expect(extendedPattern.test('bar')).toBe(true);
  const grouped = parser.parse('s/\\(foo\\)\\1/X/', false);
  expect(new RegExp(grouped.pattern.source, 'u').test('foofoo')).toBe(true);
  const bracket = parser.parse('s/[|+]/X/', false);
  expect(new RegExp(bracket.pattern.source, 'u').test('|')).toBe(true);
  const escapedSlash = parser.parse('s/a\\/b/X/', false);
  expect(new RegExp(escapedSlash.pattern.source, 'u').test('a/b')).toBe(true);
});

it('applies global substitutions and honors quiet mode', (): void => {
  const applier = new ApplySedCommand();
  const globalSub = {
    global: true,
    pattern: /a/gu,
    print: false,
    replacement: 'x',
  };
  expect(applier.transform(
    'a a\nb\n',
    [globalSub],
    false,
  )).toBe('x x\nb\n');
  expect(applier.transform(
    'a',
    [globalSub],
    true,
  )).toBe('');
});

it('applies single substitutions with print output', (): void => {
  const applier = new ApplySedCommand();
  const singleSub = {
    global: false,
    pattern: /a/gu,
    print: true,
    replacement: 'y',
  };
  expect(applier.transform(
    'a a',
    [singleSub],
    false,
  )).toBe('y a\ny a');
  expect(applier.transform(
    'b',
    [singleSub],
    false,
  )).toBe('b');
});
