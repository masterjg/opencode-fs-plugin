import { fixtureSuite, stateExpect } from '../fixture-values.js';
import {
  ONE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';

export const Q1: unknown = fixtureSuite('mv destination hardening', [
  {
    expect: stateExpect({
      before: ZERO,
      exists: [{ path: 'dangling', value: false }],
      symlink: { path: 'moved', target: 'missing-target' },
    }),
    input: { destination: 'moved', sources: ['dangling'] },
    name: 'moves a dangling symlink without a referent check',
    tool: 'mv',
  },
  {
    expect: stateExpect({
      before: ONE,
      exists: [{ path: 'alpha', value: false }],
      file: { content: 'a', path: 'beta' },
    }),
    input: {
      destination: 'beta',
      force: true,
      sources: ['alpha'],
    },
    name: 'still replaces an existing file with force',
    tool: 'mv',
  },
  {
    expect: stateExpect({
      before: TWO,
      exists: [{ path: 'source', value: false }],
      file: { content: 'new', path: 'dest' },
    }),
    input: { destination: 'dest', sources: ['source'] },
    name: 'completes a mocked cross-device move onto a regular destination',
    tool: 'mv',
  },
]);
