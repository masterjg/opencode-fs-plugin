import { defineToolCases, toolCase } from '../cases.js';
import { makeSandbox } from '../helpers.js';
import { pipeTool } from '../../src/tools/pipe.js';
import { sedTool } from '../../src/tools/sed.js';
import { seedFile } from './text-support.js';

defineToolCases('text, sort, sed and pipe tools', makeSandbox, [
  toolCase(
    'substitutes every match in a stream',
    sedTool,
    { script: 's/foo/bar/g' },
    { stdin: 'foo foo\n', stdoutEquals: 'bar bar\n' },
  ),
  toolCase(
    'substitutes in place',
    sedTool,
    {
      inPlace: true,
      paths: ['a'],
      script: 's/foo/bar/',
    },
    { before: seedFile('a', 'foo\n'), file: { content: 'bar\n', path: 'a' } },
  ),
  toolCase(
    'chains script and expressions',
    sedTool,
    { expressions: ['s/b/c/'], script: 's/a/b/' },
    { stdin: 'a\n', stdoutEquals: 'c\n' },
  ),
  toolCase(
    'rejects an unsupported command',
    sedTool,
    { script: 'd' },
    { error: 'unsupported', stdin: 'x' },
  ),
  toolCase(
    'rejects in-place editing without paths',
    sedTool,
    { inPlace: true, script: 's/a/b/' },
    'invalid',
  ),
  toolCase(
    'accepts escaped delimiters',
    sedTool,
    { script: 's/a\\/b/c/' },
    { stdin: 'a/b\n', stdoutEquals: 'c\n' },
  ),
  toolCase(
    'keeps a missing trailing newline',
    sedTool,
    { script: 's/foo/bar/' },
    { stdin: 'foo', stdoutEquals: 'bar' },
  ),
  toolCase(
    'substitutes with extended regexp enabled',
    sedTool,
    { extendedRegexp: true, script: 's/foo/bar/' },
    { stdin: 'foo\n', stdoutEquals: 'bar\n' },
  ),
  toolCase(
    'rejects a malformed script',
    sedTool,
    { script: 's/ab' },
    { error: 'invalid', stdin: 'x' },
  ),
  toolCase(
    'rejects a trailing backslash',
    sedTool,
    { script: 's/a\\' },
    { error: 'invalid', stdin: 'x' },
  ),
  toolCase(
    'chains stages and writes the output file',
    pipeTool,
    {
      output: 'out',
      stages: [
        { args: { paths: ['log'] }, tool: 'cat' },
        { args: { invert: true, pattern: 'ERROR' }, tool: 'grep' },
        { args: { unique: true }, tool: 'sort' },
      ],
    },
    {
      before: seedFile('log', 'b\na\nb\nERROR\n'),
      file: { content: 'a\nb\n', path: 'out' },
      metadata: { output: 'out' },
      stdoutEquals: 'a\nb\n',
    },
  ),
  toolCase(
    'rejects an unknown tool',
    pipeTool,
    { stages: [{ tool: 'nope' }] },
    'unsupported',
  ),
  toolCase(
    'rejects a non-pipeable tool',
    pipeTool,
    { stages: [{ tool: 'cp' }] },
    'unsupported',
  ),
  toolCase(
    'rejects a stage without stdin',
    pipeTool,
    { stages: [{ args: { pattern: 'x' }, tool: 'grep' }] },
    'invalid',
  ),
]);
