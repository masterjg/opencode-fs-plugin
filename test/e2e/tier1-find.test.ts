import {
  defineToolCases,
  toolCase,
} from '../cases.js';
import { setup, text } from './tier1-support-case.js';
import { expect } from 'vitest';
import { findTool } from '../../src/tools/find.js';
import { findTree } from './tier1-support-fixtures.js';
import { magic0 } from '../magic-numbers.js';

defineToolCases('find', setup, [
  toolCase(
    'finds by name, type, size, time, depth, perm and newer',
    findTool,
    { name: '*.txt', paths: ['dir'] },
    { before: findTree, stdoutContains: 'a.txt' },
  ),
  toolCase(
    'finds directories by type',
    findTool,
    { paths: ['dir'], type: 'd' },
    { before: findTree, stdoutContains: 'dir/sub' },
  ),
  toolCase(
    'finds by size',
    findTool,
    { paths: ['dir'], size: '+1' },
    { before: findTree, stdoutContains: 'a.txt' },
  ),
  toolCase(
    'finds by modification time',
    findTool,
    { mtime: '+1', paths: ['dir'] },
    { before: findTree, stdoutContains: 'a.txt' },
  ),
  toolCase(
    'respects maxDepth',
    findTool,
    { maxDepth: magic0, paths: ['dir'] },
    { before: findTree, check: (result): void => expect(text(result)).not.toContain('a.txt') },
  ),
  toolCase(
    'finds by permission bits',
    findTool,
    { paths: ['dir'], perm: '644' },
    { before: findTree, stdoutContains: 'a.txt' },
  ),
  toolCase(
    'finds entries newer than a file',
    findTool,
    { newer: 'dir/a.txt', paths: ['dir'] },
    { before: findTree, stdoutContains: 'b.log' },
  ),
  toolCase(
    'separates results with NUL bytes',
    findTool,
    {
      name: '*.txt',
      paths: ['dir'],
      print0: true,
    },
    { before: findTree, stdoutContains: '\0' },
  ),
  toolCase(
    'finds empty files and directories',
    findTool,
    { empty: true, paths: ['dir'] },
    { before: findTree, stdoutContains: 'sub' },
  ),
]);
