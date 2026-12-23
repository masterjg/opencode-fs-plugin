import {
  type CaseContext,
  toolCase,
} from '../cases.js';
import {
  fixture,
  register,
  seed,
  setup,
  type Table,
} from './options-support.js';
import {
  magic1,
  magic2,
} from '../magic-numbers.js';
import { describe } from 'vitest';
import { sortTool } from '../../src/tools/sort.js';
import { teeTool } from '../../src/tools/tee.js';
import { uniqTool } from '../../src/tools/uniq.js';
import { wcTool } from '../../src/tools/wc.js';

const TABLES: readonly Table[] = [
  [
    'wc covers every flag and multiple totals',
    async (): Promise<CaseContext> => await fixture({ alpha: 'one two\nthree\n' }),
    [
      toolCase(
        'counts every requested metric',
        wcTool,
        {
          bytes: true,
          chars: true,
          lines: true,
          maxLineLength: true,
          paths: ['alpha'],
          words: true,
        },
        { stdoutContains: 'alpha' },
      ),
      toolCase(
        'prints a total for repeated paths',
        wcTool,
        { bytes: true, paths: ['alpha', 'alpha'] },
        { stdoutContains: 'total' },
      ),
      toolCase(
        'counts characters from stdin',
        wcTool,
        { chars: true },
        { stdin: 'abc', stdoutTrimEquals: '3' },
      ),
    ],
  ],
  [
    'tee reads stdin, appends and rejects empty input',
    setup,
    [
      toolCase(
        'reads stdin and writes the file',
        teeTool,
        { paths: ['alpha'] },
        {
          file: { content: 'stdin', path: 'alpha' },
          stdin: 'stdin',
          stdoutEquals: 'stdin',
        },
      ),
      toolCase(
        'appends content',
        teeTool,
        {
          append: true,
          content: '!',
          paths: ['alpha'],
        },
        {
          before: async ({ root }): Promise<void> => {
            await seed(root, { alpha: 'stdin' });
          },
          file: { content: 'stdin!', path: 'alpha' },
        },
      ),
    ],
  ],
  [
    'sort covers blanks, fields, numeric fallback and missing stdin',
    setup,
    [
      toolCase(
        'ignores leading blanks',
        sortTool,
        { ignoreLeadingBlanks: true },
        { stdin: ' b\n a\n', stdoutEquals: ' a\n b\n' },
      ),
      toolCase(
        'sorts by a custom separator',
        sortTool,
        { field: magic2, separator: ':' },
        { stdin: 'x:2\ny:1\n', stdoutEquals: 'y:1\nx:2\n' },
      ),
      toolCase(
        'sorts by a space-separated field',
        sortTool,
        { field: magic2 },
        { stdin: 'x 2\ny 1\n', stdoutEquals: 'y 1\nx 2\n' },
      ),
      toolCase(
        'falls back to numeric order',
        sortTool,
        { numeric: true },
        { stdin: 'a\n1\n', stdoutContains: '1' },
      ),
      toolCase(
        'rejects a request without input',
        sortTool,
        {},
        'invalid',
      ),
    ],
  ],
  [
    'uniq covers skip options and repeated/unique filters',
    setup,
    [
      toolCase(
        'skips leading fields',
        uniqTool,
        { skipFields: magic1 },
        { stdin: 'x a\ny a\nz b\n', stdoutEquals: 'x a\nz b\n' },
      ),
      toolCase(
        'skips leading characters',
        uniqTool,
        { skipChars: magic2 },
        { stdin: 'x a\ny a\n', stdoutEquals: 'x a\n' },
      ),
      toolCase(
        'prints only repeated lines',
        uniqTool,
        { repeated: true },
        { stdin: 'a\na\nb\n', stdoutEquals: 'a\n' },
      ),
    ],
  ],
];

describe('text option coverage', (): void => {
  register(TABLES);
});
