import { ONE, ZERO } from '../../src/core/numbers.js';
import { commandHooks } from './command-misc-hooks.js';
import { runCommandRows } from './command-support-cli-runner.js';
import { withProperty } from '../values.js';

const Q1: unknown = [
  [
    'command',
    'maps a piped non-zero exit to 1',
    withProperty('$hook', ZERO),
  ],
  [
    'command',
    'applies stdin backpressure in a pipe',
    withProperty('$hook', ONE),
  ],
];

runCommandRows(Q1, commandHooks);
