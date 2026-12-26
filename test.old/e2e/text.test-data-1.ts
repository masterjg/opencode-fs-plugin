import {
  EIGHT,
  ELEVEN,
  FIVE,
  FOUR,
  NINE,
  ONE,
  SEVEN,
  SIX,
  TEN,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import {
  fixtureSuite,
  hookValue,
  stateExpect,
} from '../fixture-values.js';

export const Q1: unknown = fixtureSuite('text, sort, sed and pipe tools', [
  {
    expect: stateExpect({ before: ZERO, stdoutEquals: 'one\n\nthree\n' }),
    input: { paths: ['a'] },
    name: 'prints a plain file',
    tool: 'cat',
  },
  {
    expect: stateExpect({
      before: ONE,
      check: ZERO,
      stdoutContains: '1  one$',
    }),
    input: {
      number: true,
      paths: ['a'],
      showEnds: true,
      squeezeBlank: true,
    },
    name: 'numbers, squeezes blank lines and marks ends',
    tool: 'cat',
  },
  {
    expect: { stdin: 'a\n\nb', stdoutContains: '2  b' },
    input: { numberNonBlank: true },
    name: 'numbers non-blank stdin lines',
    tool: 'cat',
  },
  {
    expect: { stdin: 'a\n\n\nb\n', stdoutEquals: 'a\n\nb\n' },
    input: { squeezeBlank: true },
    name: 'squeezes blank stdin lines',
    tool: 'cat',
  },
  {
    expect: stateExpect({ before: TWO, stdoutEquals: '1\n2\n' }),
    input: { lines: hookValue(ZERO), paths: ['a'] },
    name: 'takes the first lines',
    tool: 'head',
  },
  {
    expect: stateExpect({ before: THREE, stdoutEquals: '1\n2' }),
    input: { bytes: hookValue(ONE), paths: ['a'] },
    name: 'takes the first bytes',
    tool: 'head',
  },
  {
    expect: stateExpect({ before: FOUR, stdoutEquals: '4\n5\n' }),
    input: { lines: hookValue(ZERO), paths: ['a'] },
    name: 'takes the last lines',
    tool: 'tail',
  },
  {
    expect: stateExpect({ before: FIVE, stdoutEquals: '3\n4\n5\n' }),
    input: {
      fromStart: true,
      lines: hookValue(ONE),
      paths: ['a'],
    },
    name: 'counts from the start',
    tool: 'tail',
  },
  {
    expect: stateExpect({ before: SIX, stdoutEquals: '5\n' }),
    input: { bytes: hookValue(ZERO), paths: ['a'] },
    name: 'takes the last bytes',
    tool: 'tail',
  },
  {
    expect: stateExpect({ before: SEVEN, stdoutContains: '==> a <==' }),
    input: {
      lines: hookValue(TWO),
      paths: ['a', 'a'],
      verbose: true,
    },
    name: 'marks several input files',
    tool: 'head',
  },
  {
    expect: { stdin: '1\n2\n3', stdoutEquals: '2\n3' },
    input: { lines: hookValue(ZERO) },
    name: 'tails stdin',
    tool: 'tail',
  },
  {
    expect: { stdin: '1\n2\n3', stdoutEquals: '2\n3' },
    input: { fromStart: true, lines: hookValue(ZERO) },
    name: 'ignores fromStart when reading a raw stream',
    tool: 'tail',
  },
  {
    expect: stateExpect({ before: EIGHT, stdoutContains: '2' }),
    input: { paths: ['a'] },
    name: 'reports the default counts',
    tool: 'wc',
  },
  {
    expect: stateExpect({ before: NINE, stdoutContains: 'a' }),
    input: {
      chars: true,
      lines: true,
      maxLineLength: true,
      paths: ['a'],
    },
    name: 'selects lines, chars and max line length',
    tool: 'wc',
  },
  {
    expect: stateExpect({ before: TEN, stdoutContains: 'total' }),
    input: { lines: true, paths: ['a', 'a'] },
    name: 'reports a total for repeated files',
    tool: 'wc',
  },
  {
    expect: { stdin: 'a b', stdoutTrimEquals: '2' },
    input: { words: true },
    name: 'counts words from stdin',
    tool: 'wc',
  },
  {
    expect: stateExpect({ check: ONE, stdin: '' }),
    input: { },
    name: 'treats empty stdin as zero',
    tool: 'wc',
  },
  {
    expect: stateExpect({ check: TWO, stdin: '  \n' }),
    input: { },
    name: 'counts a blank stdin line',
    tool: 'wc',
  },
  {
    expect: { file: { content: 'hello', path: 'a' }, stdoutEquals: 'hello' },
    input: { content: 'hello', paths: ['a', 'b'] },
    name: 'writes content to every file and stdout',
    tool: 'tee',
  },
  {
    expect: stateExpect({ before: ELEVEN, file: { content: 'hello!', path: 'a' } }),
    input: {
      append: true,
      content: '!',
      paths: ['a'],
    },
    name: 'appends content',
    tool: 'tee',
  },
  {
    expect: 'invalid',
    input: { paths: [] },
    name: 'rejects an empty paths list',
    tool: 'tee',
  },
]);
