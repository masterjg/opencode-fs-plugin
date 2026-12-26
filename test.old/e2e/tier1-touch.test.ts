import {
  EIGHT,
  FIVE,
  FOUR,
  ONE,
  SEVEN,
  SIX,
  TEN,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { defineDecodedCases } from './misc-options.js';
import { stateExpect } from '../fixture-values.js';

const MISSING_EXPECT = { exists: [{ path: 'missing', value: false }] };

const Q1: unknown = [
  {
    expect: stateExpect({ check: ZERO }),
    input: { date: '2020-01-02T03:04:05Z', paths: ['new'] },
    name: 'creates files and updates times',
    tool: 'touch',
  },
  {
    expect: stateExpect({ before: ZERO, exists: [{ path: 'new', value: true }] }),
    input: { accessOnly: true, paths: ['new'] },
    name: 'updates access time only',
    tool: 'touch',
  },
  {
    expect: stateExpect({ before: ONE, exists: [{ path: 'new', value: true }] }),
    input: {
      modifyOnly: true,
      paths: ['new'],
      reference: 'new',
    },
    name: 'updates modify time from a reference',
    tool: 'touch',
  },
  {
    expect: MISSING_EXPECT,
    input: { noCreate: true, paths: ['missing'] },
    name: 'does not create a missing file with noCreate',
    tool: 'touch',
  },
  {
    expect: stateExpect({ before: TWO, exists: [{ path: 'new', value: true }] }),
    input: { paths: ['new'], timestamp: '200102030405.06' },
    name: 'applies a timestamp',
    tool: 'touch',
  },
  {
    expect: 'invalid',
    input: { date: 'nope', paths: ['x'] },
    name: 'rejects an invalid date',
    tool: 'touch',
  },
  {
    expect: 'invalid',
    input: { paths: ['x'], timestamp: 'bad' },
    name: 'rejects an invalid timestamp',
    tool: 'touch',
  },
  {
    expect: stateExpect({ before: THREE, check: ONE }),
    input: { paths: ['alpha'], size: '2' },
    name: 'resizes files absolutely, relatively and by reference',
    tool: 'truncate',
  },
  {
    expect: stateExpect({ before: FOUR, check: TWO }),
    input: { paths: ['alpha'], size: '+3' },
    name: 'grows a file relatively',
    tool: 'truncate',
  },
  {
    expect: stateExpect({ before: FIVE, check: THREE }),
    input: { paths: ['alpha'], size: '-2' },
    name: 'shrinks a file relatively',
    tool: 'truncate',
  },
  {
    expect: MISSING_EXPECT,
    input: {
      noCreate: true,
      paths: ['missing'],
      size: '1',
    },
    name: 'does not create a missing file with noCreate',
    tool: 'truncate',
  },
  {
    expect: stateExpect({ before: SIX, error: 'invalid' }),
    input: { paths: ['alpha'] },
    name: 'rejects a resize without size or reference',
    tool: 'truncate',
  },
  {
    expect: stateExpect({ before: SEVEN, error: 'invalid' }),
    input: { paths: ['small'], size: '-2' },
    name: 'rejects shrinking below zero',
    tool: 'truncate',
  },
  {
    expect: stateExpect({ before: EIGHT, check: FOUR }),
    input: { paths: ['source'], reference: 'ref' },
    name: 'resizes from a reference file',
    tool: 'truncate',
  },
];

const HOOKS: unknown = {
  before: [
    { entries: { new: 'x' } },
    { entries: { new: 'x' } },
    { entries: { new: 'x' } },
    { entries: { alpha: '12345' } },
    { entries: { alpha: '12' } },
    { entries: { alpha: '12345' } },
    { entries: { alpha: '12345' } },
    { entries: { small: 'x' } },
    { entries: { ref: '1234567890', source: '12345' } },
  ],
  check: [
    { mtime: ['new', '2020-01-02T03:04:05.000Z'] },
    { size: ['alpha', TWO] },
    { size: ['alpha', FIVE] },
    { size: ['alpha', THREE] },
    { size: ['source', TEN] },
  ],
  title: 'touch and truncate',
};

defineDecodedCases(Q1, HOOKS);
