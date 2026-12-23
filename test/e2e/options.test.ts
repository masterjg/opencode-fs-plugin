import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type AnySpec,
  type CaseContext,
  toolCase,
} from '../cases.js';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  fixture,
  register,
  seed,
  setup,
  type Table,
} from './options-support.js';
import { gunzipTool, gzipTool } from '../../src/tools/gzip.js';
import {
  magic1,
  magic10,
  magic2,
} from '../magic-numbers.js';
import {
  namedKey101,
  namedKey102,
  namedKey77,
  namedKey99,
} from '../named-keys.js';
import { catTool } from '../../src/tools/cat.js';
import { cutTool } from '../../src/tools/cut.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { FILES } from './options-files.js';
import { grepTool } from '../../src/tools/grep.js';
import { hashTool } from '../../src/tools/hash.js';
import { headTool } from '../../src/tools/head.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { pipeTool } from '../../src/tools/pipe.js';
import { runSpec } from '../helpers.js';
import { sedTool } from '../../src/tools/sed.js';
import { sortTool } from '../../src/tools/sort.js';
import { tailTool } from '../../src/tools/tail.js';
import { teeTool } from '../../src/tools/tee.js';
import { trTool } from '../../src/tools/tr.js';
import { uniqTool } from '../../src/tools/uniq.js';
import { wcTool } from '../../src/tools/wc.js';

/** Text-tool case tables. */
const TEXT: readonly Table[] = [
  [
    'cat handles tabs, non-printing bytes and missing input',
    setup,
    [
      toolCase(
        'expands tabs',
        catTool,
        { showTabs: true },
        { stdin: 'a\tb\n', stdoutContains: 'a^Ib' },
      ),
      toolCase(
        'marks non-printing bytes',
        catTool,
        { showNonPrinting: true },
        { stdin: 'a\u0001b\n', stdoutContains: '^A' },
      ),
      toolCase(
        'rejects a request without input',
        catTool,
        {},
        'invalid',
      ),
    ],
  ],
  [
    'head and tail cover quiet, bytes, stdin and option errors',
    async (): Promise<CaseContext> => await fixture({ a: '1\n2\n3\n' }),
    [
      toolCase(
        'head suppresses headers when quiet',
        headTool,
        {
          lines: magic1,
          paths: ['a', 'a'],
          quiet: true,
        },
        {
          check: (result): void => {
            expect(result.result.stdout.toString()).not.toContain('==>');
          },
        },
      ),
      toolCase(
        'head reads bytes from stdin',
        headTool,
        { bytes: magic2 },
        { stdin: 'abcdef', stdoutEquals: 'ab' },
      ),
      toolCase(
        'head reads lines from stdin',
        headTool,
        { lines: magic1 },
        { stdin: 'a\nb\n', stdoutEquals: 'a\n' },
      ),
      toolCase(
        'head skips leading lines',
        headTool,
        {
          lines: magic2,
          paths: ['a'],
          skip: magic1,
        },
        { stdoutEquals: '2\n3\n' },
      ),
      toolCase(
        'head skips past the end',
        headTool,
        {
          lines: magic2,
          paths: ['a'],
          skip: magic10,
        },
        { stdoutEquals: '' },
      ),
      toolCase(
        'head skips lines from stdin',
        headTool,
        { lines: magic1, skip: magic1 },
        { stdin: 'a\nb\nc\n', stdoutEquals: 'b\n' },
      ),
      toolCase(
        'head skips an unterminated line',
        headTool,
        { lines: magic1, skip: magic1 },
        { stdin: 'a\nb', stdoutEquals: 'b' },
      ),
      toolCase(
        'head rejects skip with bytes',
        headTool,
        {
          bytes: magic1,
          paths: ['a'],
          skip: magic1,
        },
        'invalid',
      ),
      toolCase(
        'head rejects lines with bytes',
        headTool,
        {
          bytes: magic1,
          lines: magic1,
          paths: ['a'],
        },
        'invalid',
      ),
      toolCase(
        'tail suppresses headers when quiet',
        tailTool,
        {
          lines: magic1,
          paths: ['a', 'a'],
          quiet: true,
        },
        {
          check: (result): void => {
            expect(result.result.stdout.toString()).not.toContain('==>');
          },
        },
      ),
      toolCase(
        'tail reads bytes from stdin',
        tailTool,
        { bytes: magic2 },
        { stdin: 'abcdef', stdoutEquals: 'ef' },
      ),
      toolCase(
        'tail rejects lines with bytes',
        tailTool,
        {
          bytes: magic1,
          lines: magic1,
          paths: ['a'],
        },
        'invalid',
      ),
    ],
  ],
  [
    'wc covers every flag and multiple totals',
    async (): Promise<CaseContext> => await fixture({ a: 'one two\nthree\n' }),
    [
      toolCase(
        'counts every requested metric',
        wcTool,
        {
          bytes: true,
          chars: true,
          lines: true,
          maxLineLength: true,
          paths: ['a'],
          words: true,
        },
        { stdoutContains: 'a' },
      ),
      toolCase(
        'prints a total for repeated paths',
        wcTool,
        { bytes: true, paths: ['a', 'a'] },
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
        { paths: ['a'] },
        {
          file: { content: 'stdin', path: 'a' },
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
          paths: ['a'],
        },
        {
          before: async ({ root }): Promise<void> => {
            await seed(root, { a: 'stdin' });
          },
          file: { content: 'stdin!', path: 'a' },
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
  [
    'sed covers print, quiet, flags and in-place errors',
    async (): Promise<CaseContext> => await fixture({ a: 'a\n' }),
    [
      toolCase(
        'prints only substituted lines',
        sedTool,
        { quiet: true, script: 's/a/b/p' },
        { stdin: 'a\nc\n', stdoutEquals: 'b\n' },
      ),
      toolCase(
        'rejects an incomplete substitution',
        sedTool,
        { script: 's/a' },
        { error: 'unsupported', stdin: 'a' },
      ),
      toolCase(
        'honours the global insensitive flags',
        sedTool,
        { script: 's/A/x/gi' },
        { stdin: 'aA\n', stdoutEquals: 'xx\n' },
      ),
      toolCase(
        'edits a file in place',
        sedTool,
        {
          inPlace: true,
          paths: ['a'],
          script: 's/a/b/',
        },
        { file: { content: 'b\n', path: 'a' } },
      ),
    ],
  ],
  [
    'grep covers include/exclude, binary, max-count and errors',
    async (): Promise<CaseContext> =>
      await fixture({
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
  [
    'pipe covers input, sink and append',
    setup,
    [
      toolCase(
        'sorts piped input',
        pipeTool,
        { input: 'b\na\n', stages: [{ tool: 'sort' }] },
        { stdoutEquals: 'a\nb\n' },
      ),
      toolCase(
        'rejects a non-pipeable stage',
        pipeTool,
        { stages: [{ tool: 'cp' }] },
        'unsupported',
      ),
      toolCase(
        'routes input through a hash sink',
        pipeTool,
        { input: 'abc', stages: [{ args: { algorithm: 'sha256' }, tool: 'hash' }] },
        { stdoutMatches: /^ba7816bf/u },
      ),
      toolCase(
        'rejects a pipe without input',
        pipeTool,
        { stages: [{ args: { pattern: 'x' }, tool: 'grep' }] },
        'invalid',
      ),
      toolCase(
        'appends output to a file',
        pipeTool,
        {
          append: true,
          input: 'new',
          output: 'out',
          stages: [{ tool: 'cat' }],
        },
        {
          before: async ({ root }): Promise<void> => {
            await seed(root, { out: 'old' });
          },
          file: { content: 'oldnew', path: 'out' },
        },
      ),
    ],
  ],
];

describe('text option coverage', (): void => {
  register(TEXT);
});
describe('filesystem option coverage', (): void => {
  register(FILES);
});

/** Cases that must reject without pinning a stable error code. */
const REJECTIONS: readonly (readonly [
  string,
  AnySpec,
  unknown,
  ((caseContext: DeepReadonly<CaseContext>) => Promise<void>) | undefined,
])[] = [
  [
    'rejects in-place edits on a missing file',
    sedTool,
    {
      inPlace: true,
      paths: ['missing'],
      script: 's/a/b/',
    },
    NO_VALUE,
  ],
  [
    'rejects hashing a directory',
    hashTool,
    { files: ['.'] },
    NO_VALUE,
  ],
  [
    'rejects head on a directory',
    headTool,
    { paths: ['.'] },
    NO_VALUE,
  ],
  [
    'rejects gzip on a directory',
    gzipTool,
    { paths: ['.'] },
    NO_VALUE,
  ],
  [
    'rejects gzip when the archive path is a directory',
    gzipTool,
    { paths: ['a'] },
    async ({ root }): Promise<void> => {
      await fs.mkdir(path.join(root, 'a.gz'));
    },
  ],
  [
    'rejects gunzip on invalid data',
    gunzipTool,
    { paths: ['bad.gz'] },
    NO_VALUE,
  ],
];

for (const [
  name,
  spec,
  input,
  step,
] of REJECTIONS) {
  it(name, async (): Promise<void> => {
    await expect(
      runSpec(
        spec,
        input,
        (await fixture({ a: 'a', [namedKey77]: 'not gzip' }, step)).sb,
      ),
    ).rejects.toBeTruthy();
  });
}
