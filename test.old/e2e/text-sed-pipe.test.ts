import { fixtureSuite, stateExpect } from '../fixture-values.js';
import { ONE, ZERO } from '../../src/core/numbers.js';
import { defineDecodedSuite } from './misc-options.js';
import { PIPE_MISSING_INPUT_CASE } from './text-option-cases.js';
import { withProperty } from '../values.js';

const Q1: unknown = fixtureSuite('text, sort, sed and pipe tools', [
  {
    expect: { stdin: 'foo foo\n', stdoutEquals: 'bar bar\n' },
    input: { script: 's/foo/bar/g' },
    name: 'substitutes every match in a stream',
    tool: 'sed',
  },
  {
    expect: stateExpect({ before: ZERO, file: { content: 'bar\n', path: 'a' } }),
    input: {
      inPlace: true,
      paths: ['a'],
      script: 's/foo/bar/',
    },
    name: 'substitutes in place',
    tool: 'sed',
  },
  {
    expect: { stdin: 'a\n', stdoutEquals: 'c\n' },
    input: { expressions: ['s/b/c/'], script: 's/a/b/' },
    name: 'chains script and expressions',
    tool: 'sed',
  },
  {
    expect: { error: 'unsupported', stdin: 'x' },
    input: { script: 'd' },
    name: 'rejects an unsupported command',
    tool: 'sed',
  },
  {
    expect: 'invalid',
    input: { inPlace: true, script: 's/a/b/' },
    name: 'rejects in-place editing without paths',
    tool: 'sed',
  },
  {
    expect: { stdin: 'a/b\n', stdoutEquals: 'c\n' },
    input: { script: 's/a\\/b/c/' },
    name: 'accepts escaped delimiters',
    tool: 'sed',
  },
  {
    expect: { stdin: 'foo', stdoutEquals: 'bar' },
    input: { script: 's/foo/bar/' },
    name: 'keeps a missing trailing newline',
    tool: 'sed',
  },
  {
    expect: { stdin: 'foo\n', stdoutEquals: 'bar\n' },
    input: { extendedRegexp: true, script: 's/foo/bar/' },
    name: 'substitutes with extended regexp enabled',
    tool: 'sed',
  },
  {
    expect: { error: 'invalid', stdin: 'x' },
    input: { script: 's/ab' },
    name: 'rejects a malformed script',
    tool: 'sed',
  },
  {
    expect: { error: 'invalid', stdin: 'x' },
    input: { script: 's/a\\' },
    name: 'rejects a trailing backslash',
    tool: 'sed',
  },
  {
    expect: stateExpect({
      before: ONE,
      file: { content: 'a\nb\n', path: 'out' },
      metadata: { output: 'out' },
      stdoutEquals: 'a\nb\n',
    }),
    input: {
      output: 'out',
      stages: [
        { args: { paths: ['log'] }, tool: 'cat' },
        { args: { invert: true, pattern: 'ERROR' }, tool: 'grep' },
        { args: { unique: true }, tool: 'sort' },
      ],
    },
    name: 'chains stages and writes the output file',
    tool: 'pipe',
  },
  {
    expect: 'unsupported',
    input: { stages: [{ tool: 'nope' }] },
    name: 'rejects an unknown tool',
    tool: 'pipe',
  },
  {
    expect: 'unsupported',
    input: { stages: [{ tool: 'cp' }] },
    name: 'rejects a non-pipeable tool',
    tool: 'pipe',
  },
  { ...PIPE_MISSING_INPUT_CASE, name: 'rejects a stage without stdin' },
]);

const HOOKS: unknown = {
  before: [
    { entries: withProperty('a', 'foo\n') },
    { entries: { log: 'b\na\nb\nERROR\n' } },
  ],
};

defineDecodedSuite(Q1, HOOKS);
