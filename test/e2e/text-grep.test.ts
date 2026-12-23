import {
  type CaseContext,
  defineToolCases,
  toolCase,
} from '../cases.js';
import { grepTool } from '../../src/tools/grep.js';
import { magic1 } from '../magic-numbers.js';
import { sandboxWith } from './text-support.js';

/** Fixture files used by the grep cases. */
const grepFixtures = { main: 'one\nError two\nthree\n', second: 'error\n' };

/**
 * Creates a sandbox containing the grep fixture files.
 *
 * @returns The fixture context.
 */
const grepSetup = async function grepSetup(): Promise<CaseContext> {
  return await sandboxWith(grepFixtures);
};

defineToolCases('greps files and stdin with common flags', grepSetup, [
  toolCase(
    'finds a literal match',
    grepTool,
    { paths: ['main'], pattern: 'Error' },
    { stdoutContains: 'Error two' },
  ),
  toolCase(
    'ignores case with line numbers',
    grepTool,
    {
      ignoreCase: true,
      lineNumbers: true,
      paths: ['main', 'second'],
      pattern: 'error',
    },
    { stdoutContains: 'main:2' },
  ),
  toolCase(
    'inverts the match',
    grepTool,
    {
      invert: true,
      paths: ['main'],
      pattern: 'Error',
    },
    { stdoutContains: 'one' },
  ),
  toolCase(
    'counts matches',
    grepTool,
    {
      count: true,
      ignoreCase: true,
      paths: ['main'],
      pattern: 'e',
    },
    { stdoutContains: '3' },
  ),
  toolCase(
    'lists files with matches',
    grepTool,
    {
      filesWithMatches: true,
      ignoreCase: true,
      paths: ['main', 'second'],
      pattern: 'error',
    },
    { stdoutContains: 'second' },
  ),
  toolCase(
    'lists files without matches',
    grepTool,
    {
      filesWithoutMatch: true,
      paths: ['main', 'second'],
      pattern: 'zzz',
    },
    { stdoutContains: 'main' },
  ),
  toolCase(
    'prints only the match',
    grepTool,
    {
      onlyMatching: true,
      paths: ['main'],
      pattern: 'Error',
    },
    { stdoutContains: 'Error' },
  ),
  toolCase(
    'matches whole words',
    grepTool,
    {
      paths: ['main'],
      pattern: 'one',
      word: true,
    },
    { stdoutContains: 'one' },
  ),
  toolCase(
    'matches whole lines',
    grepTool,
    {
      line: true,
      paths: ['main'],
      pattern: 'one',
    },
    { stdoutContains: 'one' },
  ),
  toolCase(
    'matches a fixed string',
    grepTool,
    {
      fixed: true,
      paths: ['main'],
      pattern: 'Error t',
    },
    { stdoutContains: 'Error two' },
  ),
  toolCase(
    'includes context lines',
    grepTool,
    {
      context: magic1,
      paths: ['main'],
      pattern: 'Error',
    },
    { stdoutContains: 'one' },
  ),
  toolCase(
    'recurses through directories',
    grepTool,
    {
      ignoreCase: true,
      paths: ['.'],
      pattern: 'error',
      recursive: true,
    },
    { stdoutContains: 'second' },
  ),
  toolCase(
    'greps stdin',
    grepTool,
    { pattern: 'x' },
    { stdin: 'x\ny\n', stdoutEquals: 'x\n' },
  ),
  toolCase(
    'rejects an invalid pattern',
    grepTool,
    { paths: ['main'], pattern: '[' },
    'invalid',
  ),
]);
