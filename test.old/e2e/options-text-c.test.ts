import { ONE, ZERO } from '../../src/core/numbers.js';
import { hookSetup } from '../fixture-values.js';
import { registerOptionTables } from './misc-options.js';

const Q1: unknown = [
  [
    'cut covers output delimiter and invalid ranges',
    hookSetup(ZERO),
    [
      {
        expect: { stdin: 'a:b:c\n', stdoutEquals: 'a-b\n' },
        input: {
          delimiter: ':',
          fields: '1,2',
          outputDelimiter: '-',
        },
        name: 'uses a custom output delimiter',
        tool: 'cut',
      },
      {
        expect: { error: 'invalid', stdin: 'a' },
        input: { fields: '0' },
        name: 'rejects field zero',
        tool: 'cut',
      },
      {
        expect: { stdin: 'a\tb\n', stdoutEquals: 'a\n' },
        input: { fields: '1' },
        name: 'defaults to tab delimiters',
        tool: 'cut',
      },
      {
        expect: { error: 'invalid', stdin: 'a' },
        input: { fields: 'x' },
        name: 'rejects a non-numeric field',
        tool: 'cut',
      },
      {
        expect: { stdin: 'a:b:c\n', stdoutEquals: 'a:b:c\n' },
        input: { fields: '1-' },
        name: 'accepts an open range',
        tool: 'cut',
      },
    ],
  ],
  [
    'tr covers escapes, classes, ranges and invalid input',
    hookSetup(ONE),
    [
      {
        expect: { stdin: 'a\tb\t\n', stdoutEquals: 'aXbX\n' },
        input: { set1: '\\t', set2: 'X' },
        name: 'translates tab escapes',
        tool: 'tr',
      },
      {
        expect: { error: 'invalid', stdin: 'a' },
        input: { set1: '[:nope:]', set2: 'x' },
        name: 'rejects an unknown class',
        tool: 'tr',
      },
      {
        expect: { stdin: 'Ab\n', stdoutEquals: 'xb\n' },
        input: { set1: '[:upper:]', set2: 'x' },
        name: 'translates upper case',
        tool: 'tr',
      },
      {
        expect: { error: 'invalid', stdin: 'a' },
        input: { set1: 'z-a', set2: 'x' },
        name: 'rejects a reversed range',
        tool: 'tr',
      },
      {
        expect: { stdin: 'ab\n', stdoutEquals: 'xx\n' },
        input: { set1: '[:lower:]', set2: 'x' },
        name: 'translates lower case',
        tool: 'tr',
      },
      {
        expect: { stdin: 'a b\n', stdoutEquals: 'a_b\n' },
        input: { set1: '[:space:]', set2: '_' },
        name: 'translates whitespace',
        tool: 'tr',
      },
      {
        expect: { stdin: 'aZ\n', stdoutEquals: 'xx\n' },
        input: { set1: '[:alpha:]', set2: 'x' },
        name: 'translates letters',
        tool: 'tr',
      },
      {
        expect: { error: 'invalid', stdin: 'x' },
        input: { set1: '[:bad' },
        name: 'rejects an unterminated class',
        tool: 'tr',
      },
      {
        expect: { stdin: 'a' },
        input: { set1: 'a-z', set2: 'x' },
        name: 'accepts a descending range',
        tool: 'tr',
      },
    ],
  ],
];

const HOOKS: unknown = { setup: [{ }, { }] };

registerOptionTables(Q1, HOOKS);
