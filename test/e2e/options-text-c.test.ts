import {
  register,
  setup,
  type Table,
} from './options-support.js';
import { cutTool } from '../../src/tools/cut.js';
import { describe } from 'vitest';
import { toolCase } from '../cases.js';
import { trTool } from '../../src/tools/tr.js';

const TABLES: readonly Table[] = [
  [
    'cut covers output delimiter and invalid ranges',
    setup,
    [
      toolCase(
        'uses a custom output delimiter',
        cutTool,
        {
          delimiter: ':',
          fields: '1,2',
          outputDelimiter: '-',
        },
        { stdin: 'a:b:c\n', stdoutEquals: 'a-b\n' },
      ),
      toolCase(
        'rejects field zero',
        cutTool,
        { fields: '0' },
        { error: 'invalid', stdin: 'a' },
      ),
      toolCase(
        'defaults to tab delimiters',
        cutTool,
        { fields: '1' },
        { stdin: 'a\tb\n', stdoutEquals: 'a\n' },
      ),
      toolCase(
        'rejects a non-numeric field',
        cutTool,
        { fields: 'x' },
        { error: 'invalid', stdin: 'a' },
      ),
      toolCase(
        'accepts an open range',
        cutTool,
        { fields: '1-' },
        { stdin: 'a:b:c\n', stdoutEquals: 'a:b:c\n' },
      ),
    ],
  ],
  [
    'tr covers escapes, classes, ranges and invalid input',
    setup,
    [
      toolCase(
        'translates tab escapes',
        trTool,
        { set1: '\\t', set2: 'X' },
        { stdin: 'a\tb\t\n', stdoutEquals: 'aXbX\n' },
      ),
      toolCase(
        'rejects an unknown class',
        trTool,
        { set1: '[:nope:]', set2: 'x' },
        { error: 'invalid', stdin: 'a' },
      ),
      toolCase(
        'translates upper case',
        trTool,
        { set1: '[:upper:]', set2: 'x' },
        { stdin: 'Ab\n', stdoutEquals: 'xb\n' },
      ),
      toolCase(
        'rejects a reversed range',
        trTool,
        { set1: 'z-a', set2: 'x' },
        { error: 'invalid', stdin: 'a' },
      ),
      toolCase(
        'translates lower case',
        trTool,
        { set1: '[:lower:]', set2: 'x' },
        { stdin: 'ab\n', stdoutEquals: 'xx\n' },
      ),
      toolCase(
        'translates whitespace',
        trTool,
        { set1: '[:space:]', set2: '_' },
        { stdin: 'a b\n', stdoutEquals: 'a_b\n' },
      ),
      toolCase(
        'translates letters',
        trTool,
        { set1: '[:alpha:]', set2: 'x' },
        { stdin: 'aZ\n', stdoutEquals: 'xx\n' },
      ),
      toolCase(
        'rejects an unterminated class',
        trTool,
        { set1: '[:bad' },
        { error: 'invalid', stdin: 'x' },
      ),
      toolCase(
        'accepts a descending range',
        trTool,
        { set1: 'a-z', set2: 'x' },
        { stdin: 'a' },
      ),
    ],
  ],
];

describe('text option coverage', (): void => {
  register(TABLES);
});
