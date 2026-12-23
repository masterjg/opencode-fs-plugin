import { defineToolCases, toolCase } from '../cases.js';
import {
  magic0,
  magic1,
  magic2,
} from '../magic-numbers.js';
import { cutTool } from '../../src/tools/cut.js';
import { makeSandbox } from '../helpers.js';
import { sortTool } from '../../src/tools/sort.js';
import { trTool } from '../../src/tools/tr.js';
import { uniqTool } from '../../src/tools/uniq.js';

defineToolCases('text, sort, sed and pipe tools', makeSandbox, [
  toolCase(
    'sorts numerically and uniquely',
    sortTool,
    { numeric: true, unique: true },
    { stdin: '10 b\n2 a\n2 a\n', stdoutEquals: '2 a\n10 b\n' },
  ),
  toolCase(
    'reverses the order',
    sortTool,
    { reverse: true },
    { stdin: 'a\nb\n', stdoutEquals: 'b\na\n' },
  ),
  toolCase(
    'sorts by a case-insensitive field',
    sortTool,
    {
      field: magic2,
      ignoreCase: true,
      separator: ' ',
    },
    { stdin: 'x B\ny a\n', stdoutEquals: 'y a\nx B\n' },
  ),
  toolCase(
    'counts duplicate groups',
    uniqTool,
    { count: true },
    { stdin: 'a\na\nb\n', stdoutContains: '2 a' },
  ),
  toolCase(
    'keeps only repeated lines',
    uniqTool,
    { repeated: true },
    { stdin: 'a\na\nb\n', stdoutEquals: 'a\n' },
  ),
  toolCase(
    'keeps unique lines ignoring case',
    uniqTool,
    { ignoreCase: true, uniqueOnly: true },
    { stdin: 'a\nA\nb\n', stdoutEquals: 'b\n' },
  ),
  toolCase(
    'skips leading fields',
    uniqTool,
    { skipChars: magic0, skipFields: magic1 },
    { stdin: 'x a\ny a\n', stdoutEquals: 'x a\n' },
  ),
  toolCase(
    'cuts selected fields',
    cutTool,
    { delimiter: ':', fields: '1,3' },
    { stdin: 'a:b:c:d\n', stdoutEquals: 'a:c\n' },
  ),
  toolCase(
    'complements a field',
    cutTool,
    {
      complement: true,
      delimiter: ':',
      fields: '2',
    },
    { stdin: 'a:b:c\n', stdoutEquals: 'a:c\n' },
  ),
  toolCase(
    'cuts character ranges',
    cutTool,
    { characters: '1-2' },
    { stdin: 'abcd\n', stdoutEquals: 'ab\n' },
  ),
  toolCase(
    'cuts bytes',
    cutTool,
    { bytes: '2' },
    { stdin: 'abc\n', stdoutEquals: 'b\n' },
  ),
  toolCase(
    'keeps lines without a delimiter',
    cutTool,
    {
      delimiter: ':',
      fields: '1',
      onlyDelimited: true,
    },
    { stdin: 'plain\na:b\n', stdoutEquals: 'plain\na\n' },
  ),
  toolCase(
    'rejects a request with no selector',
    cutTool,
    {},
    { error: 'invalid', stdin: 'x' },
  ),
  toolCase(
    'translates a range',
    trTool,
    { set1: 'a-z', set2: 'A-Z' },
    { stdin: 'abc\n', stdoutEquals: 'ABC\n' },
  ),
  toolCase(
    'deletes a range',
    trTool,
    { delete: true, set1: '0-9' },
    { stdin: 'a1b2\n', stdoutEquals: 'ab\n' },
  ),
  toolCase(
    'squeezes repeats',
    trTool,
    { set1: 'a', squeeze: true },
    { stdin: 'aaab\n', stdoutEquals: 'ab\n' },
  ),
  toolCase(
    'deletes the complement of a range',
    trTool,
    {
      complement: true,
      delete: true,
      set1: 'a-z',
    },
    { stdin: 'a1b!\n', stdoutEquals: 'ab\n' },
  ),
  toolCase(
    'translates a character class',
    trTool,
    { set1: '[:digit:]', set2: 'x' },
    { stdin: 'a1b2\n', stdoutEquals: 'axbx\n' },
  ),
  toolCase(
    'rejects a dangling backslash',
    trTool,
    { set1: '\\' },
    { error: 'invalid', stdin: 'x' },
  ),
]);
