import {
  FIVE,
  FOUR,
  ONE,
  SIX,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { runBHooks } from './command-run-b-hooks.js';
import { runCommandRows } from './command-support-cli-runner.js';
import { withProperty } from '../values.js';

const Q1: unknown = [
  [
    'command',
    'does not forward caller proxy settings and lets procage own active proxy variables',
    withProperty('$hook', ZERO),
  ],
  [
    'command',
    'rejects commands the fs_command permission denies',
    withProperty('$hook', ONE),
  ],
  [
    'command',
    'rejects paths and shell syntax in the command name',
    withProperty('$hook', TWO),
  ],
  [
    'command',
    'resolves cwd inside the sandbox',
    withProperty('$hook', THREE),
  ],
  [
    'command',
    'aborts on the signal and refuses a pre-aborted signal',
    withProperty('$hook', FOUR),
  ],
  [
    'command',
    'rejects a permitted command that does not exist',
    withProperty('$hook', FIVE),
  ],
  [
    'command',
    'aborts during setup before a relay or child starts',
    withProperty('$hook', SIX),
  ],
];

runCommandRows(Q1, runBHooks);
