import {
  EIGHT,
  FIVE,
  FOUR,
  ONE,
  SEVEN,
  SIX,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { pathAHooks } from './command-path-a-hooks.js';
import { runCommandRows } from './command-support-cli-runner.js';
import { withProperty } from '../values.js';

const Q1: unknown = [
  [
    'command paths',
    'prepends configured paths to the child PATH and keeps the host PATH after them',
    withProperty('$hook', ZERO),
  ],
  [
    'command paths',
    'resolves a command from a configured path before the host PATH',
    withProperty('$hook', ONE),
  ],
  [
    'command paths',
    'uses a configured path in a pipe stage',
    withProperty('$hook', TWO),
  ],
  [
    'command paths',
    'uses only the configured paths for the child PATH when PATH is unset or empty',
    withProperty('$hook', THREE),
  ],
  [
    'command paths',
    'does not add executable names to the fs_command allowlist',
    withProperty('$hook', FOUR),
  ],
  [
    'command paths',
    'rejects config-only fields in the tool input',
    withProperty('$hook', FIVE),
  ],
  [
    'command paths',
    'validates and canonicalizes the commandPaths option',
    withProperty('$hook', SIX),
  ],
  [
    'command paths',
    'reports the first configured entry\'s error in configured order',
    withProperty('$hook', SEVEN),
  ],
  [
    'command paths',
    'reports a non-missing realpath failure as an access error',
    withProperty('$hook', EIGHT),
  ],
];

runCommandRows(Q1, pathAHooks);
