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
import { describe } from 'vitest';
import { pipeTool } from '../../src/tools/pipe.js';
import { sedTool } from '../../src/tools/sed.js';

const TABLES: readonly Table[] = [
  [
    'sed covers print, quiet, flags and in-place errors',
    async (): Promise<CaseContext> => await fixture({ alpha: 'a\n' }),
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
          paths: ['alpha'],
          script: 's/a/b/',
        },
        { file: { content: 'b\n', path: 'alpha' } },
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
  register(TABLES);
});
