import { THREE, TWO } from '../../src/core/numbers.js';
import { commandHooks } from './command-misc-hooks.js';
import { runCommandRows } from './command-support-cli-runner.js';
import { withProperty } from '../values.js';

const Q1: unknown = [
  [
    'command names',
    'accepts only bare executable names',
    withProperty('$hook', TWO),
  ],
  [
    'command names',
    'rejects a command when PATH is unavailable',
    withProperty('$hook', THREE),
  ],
];

runCommandRows(Q1, commandHooks);
