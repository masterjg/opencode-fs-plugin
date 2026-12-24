import { hookSetup, stateExpect } from '../fixture-values.js';
import { ONE, ZERO } from '../../src/core/numbers.js';
import { PIPE_MISSING_INPUT_CASE } from './text-option-cases.js';
import { registerOptionTables } from './misc-options.js';
import { withProperty } from '../values.js';

const Q1: unknown = [
  [
    'sed covers print, quiet, flags and in-place errors',
    hookSetup(ZERO),
    [
      {
        expect: { stdin: 'a\nc\n', stdoutEquals: 'b\n' },
        input: { quiet: true, script: 's/a/b/p' },
        name: 'prints only substituted lines',
        tool: 'sed',
      },
      {
        expect: { error: 'unsupported', stdin: 'a' },
        input: { script: 's/a' },
        name: 'rejects an incomplete substitution',
        tool: 'sed',
      },
      {
        expect: { stdin: 'aA\n', stdoutEquals: 'xx\n' },
        input: { script: 's/A/x/gi' },
        name: 'honours the global insensitive flags',
        tool: 'sed',
      },
      {
        expect: { file: { content: 'b\n', path: 'alpha' } },
        input: {
          inPlace: true,
          paths: ['alpha'],
          script: 's/a/b/',
        },
        name: 'edits a file in place',
        tool: 'sed',
      },
    ],
  ],
  [
    'pipe covers input, sink and append',
    hookSetup(ONE),
    [
      {
        expect: { stdoutEquals: 'a\nb\n' },
        input: { input: 'b\na\n', stages: [{ tool: 'sort' }] },
        name: 'sorts piped input',
        tool: 'pipe',
      },
      {
        expect: 'unsupported',
        input: { stages: [{ tool: 'cp' }] },
        name: 'rejects a non-pipeable stage',
        tool: 'pipe',
      },
      {
        expect: { stdoutMatches: withProperty('$regexp', ['^ba7816bf', 'u']) },
        input: { input: 'abc', stages: [{ args: { algorithm: 'sha256' }, tool: 'hash' }] },
        name: 'routes input through a hash sink',
        tool: 'pipe',
      },
      { ...PIPE_MISSING_INPUT_CASE, name: 'rejects a pipe without input' },
      {
        expect: stateExpect({ before: ZERO, file: { content: 'oldnew', path: 'out' } }),
        input: {
          append: true,
          input: 'new',
          output: 'out',
          stages: [{ tool: 'cat' }],
        },
        name: 'appends output to a file',
        tool: 'pipe',
      },
    ],
  ],
];

const HOOKS: unknown = {
  before: [{ entries: { out: 'old' } }],
  setup: [{ entries: { alpha: 'a\n' } }, { }],
};

registerOptionTables(Q1, HOOKS);
