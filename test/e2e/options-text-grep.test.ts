import {
  type CaseContext,
  toolCase,
} from '../cases.js';
import {
  describe,
  expect,
} from 'vitest';
import {
  fixture,
  register,
  type Table,
} from './options-support.js';
import {
  namedKey101,
  namedKey102,
  namedKey99,
} from '../named-keys.js';
import { grepTool } from '../../src/tools/grep.js';
import { magic1 } from '../magic-numbers.js';

const TABLES: readonly Table[] = [
  [
    'grep covers include/exclude, binary, max-count and errors',
    async (): Promise<CaseContext> => await fixture({
      bin: '\u0000\u0001hit',
      [namedKey99]: 'hit\nhit\n',
      [namedKey101]: 'hit\n',
      [namedKey102]: 'one\nhit\nthree\n',
    }),
    [
      toolCase(
        'includes only matching names',
        grepTool,
        {
          include: ['*.txt'],
          paths: ['dir'],
          pattern: 'hit',
          recursive: true,
        },
        {
          check: (result): void => {
            expect(result.result.stdout.toString()).toContain('a.txt');
            expect(result.result.stdout.toString()).not.toContain('b.log');
          },
        },
      ),
      toolCase(
        'skips a file outside the include list',
        grepTool,
        {
          include: ['*.txt'],
          paths: ['dir/b.log'],
          pattern: 'hit',
        },
        { stdoutEquals: '' },
      ),
      toolCase(
        'excludes matching names',
        grepTool,
        {
          exclude: ['*.log'],
          paths: ['dir'],
          pattern: 'hit',
          recursive: true,
        },
        {
          check: (result): void => {
            expect(result.result.stdout.toString()).not.toContain('b.log');
          },
        },
      ),
      toolCase(
        'limits counted matches',
        grepTool,
        {
          count: true,
          maxCount: magic1,
          paths: ['dir/a.txt'],
          pattern: 'hit',
        },
        { stdoutContains: '1' },
      ),
      toolCase(
        'reports binary files',
        grepTool,
        { paths: ['bin'], pattern: 'hit' },
        { stdoutContains: 'Binary file' },
      ),
      toolCase(
        'shows leading context',
        grepTool,
        {
          before: magic1,
          lineNumbers: true,
          paths: ['dir/context.txt'],
          pattern: 'hit',
        },
        { stdoutContains: '-' },
      ),
      toolCase(
        'shows trailing context',
        grepTool,
        {
          after: magic1,
          paths: ['dir/context.txt'],
          pattern: 'hit',
        },
        { stdoutContains: 'three' },
      ),
      toolCase(
        'rejects a directory without recursive',
        grepTool,
        { paths: ['dir'], pattern: 'hit' },
        'not-file',
      ),
      toolCase(
        'suppresses missing path messages',
        grepTool,
        {
          noMessages: true,
          paths: ['missing'],
          pattern: 'hit',
        },
        {},
      ),
    ],
  ],
];

describe('text option coverage', (): void => {
  register(TABLES);
});
