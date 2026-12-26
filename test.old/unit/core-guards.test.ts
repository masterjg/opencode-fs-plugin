import {
  arrayValue,
  iterationDone,
  mapValue,
} from '../../src/core/collection.js';
import { defineSuite, row } from './format-row-types.js';
import { groupText, matchGroups } from '../../src/core/regex-groups.js';
import {
  ONE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { boundaryKind } from '../../src/tools/diff-common.js';
import { expect } from 'vitest';
import { FsError } from '../../src/core/errors.js';
import { NO_VALUE } from '../../src/core/absent.js';

defineSuite('core helper fallbacks', [
  row('reads named and unnamed regular expression groups', (): void => {
    const named: RegExpExecArray | null = (/(?<left>a)(?<right>b)/u).exec('ab');
    const unnamed: RegExpExecArray | null = (/ab/u).exec('ab');
    if (named === null || unnamed === null) {
      throw new Error('regex fixture did not match');
    }
    expect(matchGroups(named)).toEqual({ left: 'a', right: 'b' });
    expect(matchGroups(unnamed)).toEqual({});
    const left: string = groupText(
      matchGroups(named),
      'left',
      'missing',
    );
    expect(left).toBe('a');
    expect(groupText(
      matchGroups(unnamed),
      'absent',
      'fallback',
    )).toBe('fallback');
  }),
  row('detects iterator completion with and without a done flag', (): void => {
    expect(iterationDone({ done: true, value: NO_VALUE })).toBe(true);
    expect(iterationDone({ done: false, value: ONE })).toBe(false);
    expect(iterationDone({ value: TWO })).toBe(false);
  }),
  row('reads map fallbacks and rejects missing array entries', (): void => {
    expect(mapValue(
      new Map<string, number>([['present', ONE]]),
      'present',
      TWO,
    )).toBe(ONE);
    const missingMap: Map<string, number> = new Map<string, number>();
    const fallback: number = mapValue(
      missingMap,
      'absent',
      TWO,
    );
    expect(fallback).toBe(TWO);
    expect(arrayValue(
      [TWO],
      ZERO,
      'missing',
    )).toBe(TWO);
    expect((): number => arrayValue(
      [],
      ZERO,
      'missing',
    )).toThrow(FsError);
  }),
  row('classifies a missing operand stat as a file', (): void => {
    expect(boundaryKind(NO_VALUE)).toBe('file');
  }),
]);
