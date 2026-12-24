import {
  EIGHT,
  FIVE,
  FOUR,
  NINE,
  SEVEN,
  SIX,
} from '../../src/core/numbers.js';
import { commandHooks } from './command-misc-hooks.js';
import { runCommandRows } from './command-support-cli-runner.js';
import { withProperty } from '../values.js';

const Q1: unknown = [
  [
    'command environment validation',
    'returns an empty object when the option is unset',
    withProperty('$hook', FOUR),
  ],
  [
    'command environment validation',
    'accepts standard names and string values, including empty',
    withProperty('$hook', FIVE),
  ],
  [
    'command environment validation',
    'rejects non-object shapes',
    withProperty('$hook', SIX),
  ],
  [
    'command environment validation',
    'rejects invalid environment names without echoing the key',
    withProperty('$hook', SEVEN),
  ],
  [
    'command environment validation',
    'rejects the plugin-managed PATH and TMPDIR names',
    withProperty('$hook', EIGHT),
  ],
  [
    'command environment validation',
    'rejects non-string and NUL values without echoing the value',
    withProperty('$hook', NINE),
  ],
];

runCommandRows(Q1, commandHooks);
