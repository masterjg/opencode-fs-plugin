import {
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { runCommandRows } from './command-support-cli-runner.js';
import { sandboxAHooks } from './command-sandbox-a-hooks.js';
import { withProperty } from '../values.js';

const Q1: unknown = [
  [
    'command sandbox helpers',
    'discovers and filters blocked paths',
    withProperty('$hook', ZERO),
  ],
  [
    'command sandbox helpers',
    'ignores paths printed by the child',
    withProperty('$hook', ONE),
  ],
  [
    'command sandbox helpers',
    'never treats a relay denial as a filesystem path',
    withProperty('$hook', TWO),
  ],
  [
    'command sandbox helpers',
    'grants no implicit roots and only the configured command roots',
    withProperty('$hook', THREE),
  ],
];

runCommandRows(Q1, sandboxAHooks);
