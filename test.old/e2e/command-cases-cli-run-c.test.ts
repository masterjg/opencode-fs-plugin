import {
  FIVE,
  FOUR,
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { runCHooks } from './command-run-c-hooks.js';
import { runCommandRows } from './command-support-cli-runner.js';
import { withProperty } from '../values.js';

const Q1: unknown = [
  [
    'command',
    'does not grant an external path from the child\'s stderr',
    withProperty('$hook', ZERO),
  ],
  [
    'command',
    'reports a denied external write without a path grant',
    withProperty('$hook', ONE),
  ],
  [
    'command',
    'never grants paths printed by the child',
    withProperty('$hook', TWO),
  ],
  [
    'command',
    'reports a repeated denied path without inventing a grant',
    withProperty('$hook', THREE),
  ],
  [
    'command',
    'kills detached descendants',
    withProperty('$hook', FOUR),
  ],
  [
    'command',
    'works as a pipe filter',
    withProperty('$hook', FIVE),
  ],
];

runCommandRows(Q1, runCHooks);
