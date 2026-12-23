import {
  arrayValue,
  iterationDone,
  mapValue,
} from '../../src/core/collection.js';
import {
  describe,
  expect,
  it,
} from 'vitest';
import { groupText, matchGroups } from '../../src/core/regex-groups.js';
import {
  magic0,
  magic1,
  magic2,
} from '../magic-numbers.js';
import { boundaryKind } from '../../src/tools/diff-common.js';
import { FsError } from '../../src/core/errors.js';
import { NO_VALUE } from '../../src/core/absent.js';

const regexGroupsCase = (): void => {
  const named: RegExpExecArray | null = (/(?<left>a)(?<right>b)/u).exec('ab');
  const unnamed: RegExpExecArray | null = (/ab/u).exec('ab');
  if (named === null || unnamed === null) {
    throw new Error('regex fixture did not match');
  }
  expect(matchGroups(named)).toEqual({ left: 'a', right: 'b' });
  expect(matchGroups(unnamed)).toEqual({});
  expect(groupText(
    matchGroups(named),
    'left',
    'missing',
  )).toBe('a');
  expect(groupText(
    matchGroups(unnamed),
    'absent',
    'fallback',
  )).toBe('fallback');
};

const iteratorDoneCase = (): void => {
  expect(iterationDone({ done: true, value: NO_VALUE })).toBe(true);
  expect(iterationDone({ done: false, value: magic1 })).toBe(false);
  expect(iterationDone({ value: magic2 })).toBe(false);
};

const mapFallbackCase = (): void => {
  expect(mapValue(
    new Map<string, number>([['present', magic1]]),
    'present',
    magic2,
  )).toBe(magic1);
  expect(mapValue(
    new Map<string, number>(),
    'absent',
    magic2,
  )).toBe(magic2);
  expect(arrayValue(
    [magic2],
    magic0,
    'missing',
  )).toBe(magic2);
  expect((): number => arrayValue(
    [],
    magic0,
    'missing',
  )).toThrow(FsError);
};

const boundaryKindCase = (): void => {
  expect(boundaryKind(NO_VALUE)).toBe('file');
};

describe('core helper fallbacks', (): void => {
  it('reads named and unnamed regular expression groups', regexGroupsCase);
  it('detects iterator completion with and without a done flag', iteratorDoneCase);
  it('reads map fallbacks and rejects missing array entries', mapFallbackCase);
  it('classifies a missing operand stat as a file', boundaryKindCase);
});
