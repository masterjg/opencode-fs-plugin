import {
  FIVE,
  FOUR,
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { withProperty } from '../values.js';

export const T1: unknown[] = [
  [
    'curl request cases',
    'sends text and JSON request bodies',
    withProperty('$hook', ZERO),
  ],
  [
    'curl request cases',
    'honors failOnError, maxBytes, HEAD and status metadata',
    withProperty('$hook', ONE),
  ],
  [
    'curl request cases',
    'rejects bad URLs, schemes and checksums',
    withProperty('$hook', TWO),
  ],
  [
    'curl request cases',
    'times out, aborts, and maps connection failures',
    withProperty('$hook', THREE),
  ],
  [
    'curl request cases',
    'propagates permission denials',
    withProperty('$hook', FOUR),
  ],
  [
    'curl request cases',
    'works as a pipe source',
    withProperty('$hook', FIVE),
  ],
];
