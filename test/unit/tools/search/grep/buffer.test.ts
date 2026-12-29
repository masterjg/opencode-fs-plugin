import { expect, it } from 'vitest';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { BuildGrepOptions } from '@/tools/search/grep/build-grep-options.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { RenderGrepMatch } from '@/tools/search/grep/criteria/render-grep-match.js';
import { SearchGrepBuffer } from '@/tools/search/grep/search-grep-buffer.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

it('derives default and configured regex options', (): void => {
  const builder = new BuildGrepOptions();
  const defaults = builder.build({ pattern: 'a' }, false);
  expect(defaults.regex.source).toBe('a');
  expect(defaults.regex.flags).toBe('');
  expect(defaults.summary).toBe(false);
  expect(typeof defaults.maxCount).toBe('undefined');
  const contextual = builder.build({ context: ONE, pattern: 'a' }, true);
  expect(contextual.after).toBe(ONE);
  expect(contextual.before).toBe(ONE);
  expect(contextual.showName).toBe(true);
  const configured = builder.build({
    after: TWO,
    before: TWO,
    context: ONE,
    maxCount: ONE,
    pattern: 'a',
    word: true,
  }, false);
  expect(configured).toMatchObject({
    after: TWO,
    before: TWO,
    maxCount: ONE,
  });
  const limited = builder.build({ limit: TWO, pattern: 'a' }, false);
  expect(limited.maxCount).toBe(TWO);
});

it('compiles fixed word line and flag combinations', (): void => {
  const builder = new BuildGrepOptions();
  const combined = builder.build({
    fixed: true,
    ignoreCase: true,
    line: true,
    onlyMatching: true,
    pattern: 'a.b',
    word: true,
  }, true);
  expect(combined.regex.source).toBe('^(?:\\b(?:a\\.b)\\b)$');
  expect(combined.regex.flags).toBe('gi');
  const literal = builder.build({ fixed: false, pattern: 'a.b' }, false);
  expect(literal.regex.source).toBe('a.b');
  const lineOnly = builder.build({ line: true, pattern: 'a' }, true);
  expect(lineOnly.regex.source).toBe('^(?:a)$');
});

it('rejects invalid regular expression patterns', (): void => {
  const builder = new BuildGrepOptions();
  expect(() => builder.build({ pattern: '[' }, false)).toThrow('Invalid pattern:');
});

it('aggregates every summary flag combination', (): void => {
  const builder = new BuildGrepOptions();
  expect(builder.build({ count: true, pattern: 'a' }, false).summary).toBe(true);
  expect(builder.build({ filesWithMatches: true, pattern: 'a' }, false).summary).toBe(true);
  expect(builder.build({ filesWithoutMatch: true, pattern: 'a' }, false).summary).toBe(true);
  expect(builder.build({ pattern: 'a' }, false).summary).toBe(false);
});

it('searches text buffers with prefixes and overlapping context', (): void => {
  const searcher = new SearchGrepBuffer();
  const numbered = new BuildGrepOptions().build({ lineNumbers: true, pattern: 'hit' }, true);
  const match = searcher.search(
    'a.txt',
    Buffer.from('zero\nhit\n'),
    numbered,
  );
  expect(match).toEqual({ lines: ['a.txt:2:hit'], matched: true });
  const options = new BuildGrepOptions().build({
    context: ONE,
    lineNumbers: true,
    pattern: 'hit',
  }, true);
  const context = searcher.search(
    'ctx.txt',
    Buffer.from('zero\nhit1\nhit2\nthree\n'),
    options,
  );
  expect(context).toEqual({
    lines: [
      'ctx.txt-1-zero',
      'ctx.txt:2:hit1',
      'ctx.txt-3-hit2',
      'ctx.txt-4-three',
    ],
    matched: true,
  });
});

it('emits only-matching substrings for a global regex', (): void => {
  const options = new BuildGrepOptions().build({ onlyMatching: true, pattern: 'a' }, false);
  const result = new SearchGrepBuffer().search(
    'stdin',
    Buffer.from('aaa\n'),
    options,
  );
  expect(result).toEqual({
    lines: [
      'a',
      'a',
      'a',
    ],
    matched: true,
  });
});

it('reports binary buffers for matching and non-matching content', (): void => {
  const searcher = new SearchGrepBuffer();
  const options = new BuildGrepOptions().build({ pattern: 'hit' }, false);
  const found = searcher.search(
    'bin',
    Buffer.from('\u0000hit'),
    options,
  );
  expect(found).toEqual({ lines: ['Binary file bin matches'], matched: true });
  const missed = searcher.search(
    'bin',
    Buffer.from('\u0000zzz'),
    options,
  );
  expect(missed).toEqual({ lines: [], matched: false });
});

it('searches empty buffers without matches', (): void => {
  const options = new BuildGrepOptions().build({ pattern: 'a' }, false);
  const result = new SearchGrepBuffer().search(
    'empty',
    Buffer.from(''),
    options,
  );
  expect(result).toEqual({ lines: [], matched: false });
});

it('renders matched grep results', (): void => {
  const results = new BufferResultFactory();
  const renderer = new RenderGrepMatch(results);
  const matched = renderer.render(
    ['a'],
    ONE,
    true,
  );
  expect(matched).toEqual(results.text(
    'a\n',
    { files: ONE, matched: true },
    ZERO,
  ));
});

it('renders unmatched grep results', (): void => {
  const results = new BufferResultFactory();
  const renderer = new RenderGrepMatch(results);
  const missed = renderer.render(
    [],
    ONE,
    false,
  );
  expect(missed).toEqual(results.text(
    '',
    { files: ONE, matched: false },
    ONE,
  ));
});

it('renders empty grep results', (): void => {
  const results = new BufferResultFactory();
  const renderer = new RenderGrepMatch(results);
  expect(renderer.empty()).toEqual(results.text(
    '',
    { files: ZERO, matched: false },
    ONE,
  ));
});
