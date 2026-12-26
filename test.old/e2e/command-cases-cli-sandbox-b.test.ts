import {
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { runCommandRows } from './command-support-cli-runner.js';
import { sandboxBHooks } from './command-sandbox-b-hooks.js';
import { withProperty } from '../values.js';

const Q1: unknown = [
  [
    'command sandbox helpers',
    'classifies blocked results',
    withProperty('$hook', ZERO),
  ],
  [
    'command sandbox helpers',
    'keeps actionable violations only',
    withProperty('$hook', ONE),
  ],
  [
    'command sandbox helpers',
    'recognizes only a net-proxy capability gap',
    withProperty('$hook', TWO),
  ],
  [
    'command sandbox helpers',
    'explains a blocked run for each network mode',
    withProperty('$hook', THREE),
  ],
];

runCommandRows(Q1, sandboxBHooks);
