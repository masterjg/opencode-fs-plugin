import { expect, it } from 'vitest';
import { groupText } from '@/core/support/regex/group-text.js';
import { matchGroups } from '@/core/support/regex/match-groups.js';

it('reads named and unnamed regular expression groups', (): void => {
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
});
