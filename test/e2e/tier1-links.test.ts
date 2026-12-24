import {
  EIGHT,
  FIVE,
  FOUR,
  NINE,
  ONE,
  SEVEN,
  SIX,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { fixtureSuite, stateExpect } from '../fixture-values.js';
import { defineDecodedSuite } from './misc-options.js';

const Q1: unknown = fixtureSuite('links', [
  {
    expect: stateExpect({ before: ZERO, check: ZERO }),
    input: {
      destination: 'sym',
      sources: ['target'],
      symbolic: true,
    },
    name: 'creates and reads symbolic and hard links',
    tool: 'ln',
  },
  {
    expect: stateExpect({ before: ONE, stdoutContains: 'target' }),
    input: { paths: ['sym'] },
    name: 'reads a symbolic link',
    tool: 'readlink',
  },
  {
    expect: stateExpect({ before: TWO, check: ONE }),
    input: { mode: 'canonical', paths: ['sym'] },
    name: 'resolves a canonical symbolic link',
    tool: 'readlink',
  },
  {
    expect: stateExpect({ before: THREE, check: TWO }),
    input: { mode: 'canonical', paths: ['dangling'] },
    name: 'resolves a dangling canonical target',
    tool: 'readlink',
  },
  {
    expect: stateExpect({ before: FOUR, error: 'io' }),
    input: { mode: 'canonical', paths: ['cycle1'] },
    name: 'rejects a symbolic link cycle',
    tool: 'readlink',
  },
  {
    expect: stateExpect({ before: FIVE, check: THREE }),
    input: {
      mode: 'existing',
      noNewline: true,
      paths: ['sym'],
    },
    name: 'reads an existing target without a newline',
    tool: 'readlink',
  },
  {
    expect: { stdoutContains: 'nope' },
    input: { mode: 'missing', paths: ['nope'] },
    name: 'reports a missing link target',
    tool: 'readlink',
  },
  {
    expect: stateExpect({ before: SIX, check: FOUR }),
    input: { destination: 'hard', sources: ['target'] },
    name: 'creates a hard link',
    tool: 'ln',
  },
  {
    expect: stateExpect({ before: SEVEN, symlink: { path: 'rel', target: 'target' } }),
    input: {
      destination: 'rel',
      relative: true,
      sources: ['target'],
      symbolic: true,
    },
    name: 'creates a relative symbolic link',
    tool: 'ln',
  },
  {
    expect: stateExpect({ before: EIGHT, symlink: { path: 'rel', target: 'target' } }),
    input: {
      destination: 'rel',
      force: true,
      sources: ['target'],
      symbolic: true,
    },
    name: 'replaces a symbolic link with force',
    tool: 'ln',
  },
  {
    expect: stateExpect({ before: NINE, error: 'not-file' }),
    input: { paths: ['target'] },
    name: 'rejects reading a regular file',
    tool: 'readlink',
  },
]);

const HOOKS: unknown = {
  before: [
    { entries: { target: 'x' } },
    { entries: { sym: { symlink: 'target' }, target: 'x' } },
    { entries: { sym: { symlink: 'target' }, target: 'x' } },
    { entries: { dangling: { symlink: 'missing-target' } } },
    { entries: { cycle1: { symlink: 'cycle2' }, cycle2: { symlink: 'cycle1' } } },
    { entries: { sym: { symlink: 'target' }, target: 'x' } },
    { entries: { target: 'x' } },
    { entries: { target: 'x' } },
    { entries: { rel: { symlink: 'target' }, target: 'x' } },
    { entries: { target: 'x' } },
  ],
  check: [
    { symlink: 'sym' },
    { hasPath: 'target' },
    { hasPath: 'missing-target' },
    { pathEquals: 'target' },
    { hardlink: ['hard', 'target'] },
  ],
};

defineDecodedSuite(Q1, HOOKS);
