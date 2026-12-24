import {
  FIVE,
  FOUR,
  ONE,
  SIX,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import {
  fixtureSuite,
  hookValue,
  stateExpect,
} from '../fixture-values.js';

export const Q1: unknown = fixtureSuite('cp destination hardening', [
  {
    expect: stateExpect({
      before: ZERO,
      check: ZERO,
      file: { content: 'new', path: 'target' },
    }),
    input: { destination: 'link', sources: ['src'] },
    name: 'follows an internal destination symlink without replacing the link',
    tool: 'cp',
  },
  {
    expect: stateExpect({
      before: ONE,
      check: ONE,
      file: { content: 'keep', path: 'existing' },
      metadata: { copied: hookValue(ZERO) },
    }),
    input: {
      archive: true,
      destination: 'existing',
      noClobber: true,
      sources: ['link'],
    },
    name: 'skips an existing destination with archive noClobber',
    tool: 'cp',
  },
  {
    expect: stateExpect({
      before: TWO,
      check: TWO,
      file: { content: 'target', path: 'target' },
      symlink: { path: 'link2', target: 'target' },
    }),
    input: {
      archive: true,
      destination: 'link2',
      sources: ['link'],
    },
    name: 'replaces an internal destination symlink without touching its outside referent',
    tool: 'cp',
  },
  {
    expect: stateExpect({ before: THREE, file: { content: 'src', path: 'new' } }),
    input: {
      destination: 'new',
      noClobber: true,
      sources: ['src'],
    },
    name: 'still creates a missing destination under noClobber',
    tool: 'cp',
  },
  {
    expect: stateExpect({
      before: FOUR,
      check: THREE,
      symlink: { path: 'copy', target: 'missing-target' },
    }),
    input: {
      archive: true,
      destination: 'copy',
      sources: ['dangling'],
    },
    name: 'copies a dangling archived symlink without a referent check',
    tool: 'cp',
  },
  {
    expect: stateExpect({
      before: FIVE,
      check: FOUR,
      metadata: { copied: hookValue(ZERO) },
    }),
    input: {
      destination: 'dangling',
      noClobber: true,
      sources: ['src'],
    },
    name: 'does not create a noClobber destination\'s dangling symlink referent',
    tool: 'cp',
  },
  {
    expect: stateExpect({ before: SIX, check: FIVE }),
    input: { destination: 'dangling', sources: ['src'] },
    name: 'gates and writes a dangling destination symlink target outside',
    tool: 'cp',
  },
]);
