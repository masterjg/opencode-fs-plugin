import { defineToolCases, toolCase } from '../cases.js';
import {
  magic1,
  magic2,
  magic3,
} from '../magic-numbers.js';
import {
  makeSandbox,
  type RunSpecResult,
} from '../helpers.js';
import {
  noBlankLine,
  seedFile,
  wcColumns,
} from './text-support.js';
import { catTool } from '../../src/tools/cat.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { headTool } from '../../src/tools/head.js';
import { tailTool } from '../../src/tools/tail.js';
import { teeTool } from '../../src/tools/tee.js';
import { wcTool } from '../../src/tools/wc.js';

/** Shared fixture body for the tail/head file cases. */
const digits = '1\n2\n3\n4\n5\n';

defineToolCases('text, sort, sed and pipe tools', makeSandbox, [
  toolCase(
    'prints a plain file',
    catTool,
    { paths: ['a'] },
    { before: seedFile('a', 'one\n\nthree\n'), stdoutEquals: 'one\n\nthree\n' },
  ),
  toolCase(
    'numbers, squeezes blank lines and marks ends',
    catTool,
    {
      number: true,
      paths: ['a'],
      showEnds: true,
      squeezeBlank: true,
    },
    {
      before: seedFile('a', 'one\n\nthree\n'),
      check: noBlankLine,
      stdoutContains: '1  one$',
    },
  ),
  toolCase(
    'numbers non-blank stdin lines',
    catTool,
    { numberNonBlank: true },
    { stdin: 'a\n\nb', stdoutContains: '2  b' },
  ),
  toolCase(
    'squeezes blank stdin lines',
    catTool,
    { squeezeBlank: true },
    { stdin: 'a\n\n\nb\n', stdoutEquals: 'a\n\nb\n' },
  ),
  toolCase(
    'takes the first lines',
    headTool,
    { lines: magic2, paths: ['a'] },
    { before: seedFile('a', digits), stdoutEquals: '1\n2\n' },
  ),
  toolCase(
    'takes the first bytes',
    headTool,
    { bytes: magic3, paths: ['a'] },
    { before: seedFile('a', digits), stdoutEquals: '1\n2' },
  ),
  toolCase(
    'takes the last lines',
    tailTool,
    { lines: magic2, paths: ['a'] },
    { before: seedFile('a', digits), stdoutEquals: '4\n5\n' },
  ),
  toolCase(
    'counts from the start',
    tailTool,
    {
      fromStart: true,
      lines: magic3,
      paths: ['a'],
    },
    { before: seedFile('a', digits), stdoutEquals: '3\n4\n5\n' },
  ),
  toolCase(
    'takes the last bytes',
    tailTool,
    { bytes: magic2, paths: ['a'] },
    { before: seedFile('a', digits), stdoutEquals: '5\n' },
  ),
  toolCase(
    'marks several input files',
    headTool,
    {
      lines: magic1,
      paths: ['a', 'a'],
      verbose: true,
    },
    { before: seedFile('a', digits), stdoutContains: '==> a <==' },
  ),
  toolCase(
    'tails stdin',
    tailTool,
    { lines: magic2 },
    { stdin: '1\n2\n3', stdoutEquals: '2\n3' },
  ),
  toolCase(
    'ignores fromStart when reading a raw stream',
    tailTool,
    { fromStart: true, lines: magic2 },
    { stdin: '1\n2\n3', stdoutEquals: '2\n3' },
  ),
  toolCase(
    'reports the default counts',
    wcTool,
    { paths: ['a'] },
    { before: seedFile('a', 'one two\nthree\n'), stdoutContains: '2' },
  ),
  toolCase(
    'selects lines, chars and max line length',
    wcTool,
    {
      chars: true,
      lines: true,
      maxLineLength: true,
      paths: ['a'],
    },
    { before: seedFile('a', 'one two\nthree\n'), stdoutContains: 'a' },
  ),
  toolCase(
    'reports a total for repeated files',
    wcTool,
    { lines: true, paths: ['a', 'a'] },
    { before: seedFile('a', 'one two\nthree\n'), stdoutContains: 'total' },
  ),
  toolCase(
    'counts words from stdin',
    wcTool,
    { words: true },
    { stdin: 'a b', stdoutTrimEquals: '2' },
  ),
  toolCase(
    'treats empty stdin as zero',
    wcTool,
    {},
    {
      check: (result: DeepReadonly<RunSpecResult<never>>): void => {
        expect(wcColumns(result)).toEqual([
          '0',
          '0',
          '0',
        ]);
      },
      stdin: '',
    },
  ),
  toolCase(
    'counts a blank stdin line',
    wcTool,
    {},
    {
      check: (result: DeepReadonly<RunSpecResult<never>>): void => {
        expect(wcColumns(result)).toEqual([
          '1',
          '0',
          '3',
        ]);
      },
      stdin: '  \n',
    },
  ),
  toolCase(
    'writes content to every file and stdout',
    teeTool,
    { content: 'hello', paths: ['a', 'b'] },
    { file: { content: 'hello', path: 'a' }, stdoutEquals: 'hello' },
  ),
  toolCase(
    'appends content',
    teeTool,
    {
      append: true,
      content: '!',
      paths: ['a'],
    },
    { before: seedFile('a', 'hello'), file: { content: 'hello!', path: 'a' } },
  ),
  toolCase(
    'rejects an empty paths list',
    teeTool,
    { paths: [] },
    'invalid',
  ),
]);
