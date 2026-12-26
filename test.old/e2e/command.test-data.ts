import {
  EIGHT,
  ELEVEN,
  FIVE,
  FOUR,
  NINE,
  ONE,
  SEVEN,
  SIX,
  TEN,
  THREE,
  TWELVE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { withProperty } from '../values.js';

export const Q1: unknown[] = [
  [
    'command',
    'runs a permitted command and returns JSON',
    withProperty('$hook', ZERO),
  ],
  [
    'command',
    'captures stderr and a non-zero exit code',
    withProperty('$hook', ONE),
  ],
  [
    'command',
    'passes arguments verbatim without a shell',
    withProperty('$hook', TWO),
  ],
  [
    'command',
    'feeds direct stdin',
    withProperty('$hook', THREE),
  ],
  [
    'command',
    'times out and kills the process',
    withProperty('$hook', FOUR),
  ],
  [
    'command',
    'returns the full stdout',
    withProperty('$hook', FIVE),
  ],
  [
    'command',
    'rejects NUL bytes in arguments',
    withProperty('$hook', SIX),
  ],
  [
    'command',
    'returns exit code 1 when the child is killed by a signal',
    withProperty('$hook', SEVEN),
  ],
  [
    'command',
    'returns the full stderr',
    withProperty('$hook', EIGHT),
  ],
  [
    'command',
    'forces SIGKILL when the child ignores SIGTERM',
    withProperty('$hook', NINE),
  ],
  [
    'command',
    'survives a child closing stdin before the write completes',
    withProperty('$hook', TEN),
  ],
  [
    'command',
    'reports a missing executable',
    withProperty('$hook', ELEVEN),
  ],
  [
    'command',
    'works as a pipe source',
    withProperty('$hook', TWELVE),
  ],
];
