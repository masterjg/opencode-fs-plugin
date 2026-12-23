import { defineToolCases, toolCase } from '../cases.js';
import { FIXTURES, setup } from './batch1-coverage-support.js';
import {
  magic1,
  magic2,
  magic80,
} from '../magic-numbers.js';
import { base64Tool } from '../../src/tools/base64.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { foldTool } from '../../src/tools/fold.js';
import { nlTool } from '../../src/tools/nl.js';
import { odTool } from '../../src/tools/od.js';
import { pasteTool } from '../../src/tools/paste.js';
import { revTool } from '../../src/tools/rev.js';
import type { RunSpecResult } from '../helpers.js';
import { shufTool } from '../../src/tools/shuf.js';
import { stringsTool } from '../../src/tools/strings.js';
import { tacTool } from '../../src/tools/tac.js';

defineToolCases('path inputs for filters', setup, [
  toolCase(
    'reads files for tac, rev, nl, fold, shuf and strings: tac',
    tacTool,
    { paths: ['a'] },
    { before: FIXTURES.one('a', 'aa\nbb\n'), stdoutEquals: 'bb\naa\n' },
  ),
  toolCase(
    'reads files for tac, rev, nl, fold, shuf and strings: rev',
    revTool,
    { paths: ['a'] },
    { before: FIXTURES.one('a', 'aa\nbb\n'), stdoutEquals: 'aa\nbb\n' },
  ),
  toolCase(
    'reads files for tac, rev, nl, fold, shuf and strings: nl',
    nlTool,
    { paths: ['a'], width: magic2 },
    { before: FIXTURES.one('a', 'aa\nbb\n'), stdoutContains: ' 1\taa' },
  ),
  toolCase(
    'reads files for tac, rev, nl, fold, shuf and strings: fold',
    foldTool,
    { paths: ['a'], width: magic1 },
    { before: FIXTURES.one('a', 'aa\nbb\n'), stdoutEquals: 'a\na\nb\nb\n' },
  ),
  toolCase(
    'reads files for tac, rev, nl, fold, shuf and strings: shuf',
    shufTool,
    { paths: ['a'] },
    {
      before: FIXTURES.one('a', 'aa\nbb\n'),
      check: (result: DeepReadonly<RunSpecResult<never>>): void => expect(result.result.stdout.toString().trim()
        .split('\n')
        .sort()).toEqual(['aa', 'bb']),
    },
  ),
  toolCase(
    'reads files for tac, rev, nl, fold, shuf and strings: strings',
    stringsTool,
    { paths: ['bin'] },
    { before: FIXTURES.one('bin', Buffer.from('hello\0world')), stdoutEquals: 'hello\nworld\n' },
  ),
  toolCase(
    'encodes and decodes base64 files with the default wrap: encode',
    base64Tool,
    { paths: ['long'] },
    {
      before: FIXTURES.one('long', 'x'.repeat(magic80)),
      check: (result): void => expect(result.result.stdout.toString().split('\n')
        .filter(Boolean)).toHaveLength(magic2),
    },
  ),
  toolCase(
    'encodes and decodes base64 files with the default wrap: decode',
    base64Tool,
    { decode: true, paths: ['b64'] },
    { before: FIXTURES.one('b64', 'aGVsbG8='), stdoutEquals: 'hello' },
  ),
  toolCase(
    'handles empty od output and default paste delimiters: od empty',
    odTool,
    { paths: ['empty'] },
    { before: FIXTURES.one('empty', ''), stdoutEquals: '' },
  ),
  toolCase(
    'handles empty od output and default paste delimiters: paste columns',
    pasteTool,
    { paths: ['a', 'b'] },
    { before: FIXTURES.pair, stdoutEquals: 'a\tb\n' },
  ),
  toolCase(
    'handles empty od output and default paste delimiters: paste serial',
    pasteTool,
    { paths: ['a', 'b'], serial: true },
    { before: FIXTURES.pair, stdoutEquals: 'a\nb\n' },
  ),
]);
