import {
  FIVE,
  FOUR,
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { pathBHooks } from './command-path-b-hooks.js';
import { runCommandRows } from './command-support-cli-runner.js';
import { withProperty } from '../values.js';

const Q1: unknown = [
  [
    'command paths',
    'deduplicates canonical paths without reordering',
    withProperty('$hook', ZERO),
  ],
  [
    'command paths',
    'executes a configured-path symlink to an outside executable',
    withProperty('$hook', ONE),
  ],
  [
    'command paths',
    'executes a symlink target outside the configured entry',
    withProperty('$hook', TWO),
  ],
  [
    'command paths',
    'resolves only executable files from configured paths in order',
    withProperty('$hook', THREE),
  ],
  [
    'command paths',
    'skips a directory named like the command and finds the later executable',
    withProperty('$hook', FOUR),
  ],
  [
    'command paths',
    'rejects a config symlink that resolves into the project root',
    withProperty('$hook', FIVE),
  ],
];

runCommandRows(Q1, pathBHooks);
