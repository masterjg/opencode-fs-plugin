import { expect, it } from 'vitest';
import { DefaultRegexGroups } from '@/core/support/regex/default-regex-groups.js';

const regexGroups = new DefaultRegexGroups();

it('reads named and unnamed regular expression groups', (): void => {
  const named: RegExpExecArray | null = (/(?<left>a)(?<right>b)/u).exec('ab');
  const unnamed: RegExpExecArray | null = (/ab/u).exec('ab');
  if (named === null || unnamed === null) {
    throw new Error('regex fixture did not match');
  }
  expect(regexGroups.match(named)).toEqual({ left: 'a', right: 'b' });
  expect(regexGroups.match(unnamed)).toEqual({});
  expect(regexGroups.text(
    regexGroups.match(named),
    'left',
    'missing',
  )).toBe('a');
  expect(regexGroups.text(
    regexGroups.match(named),
    'absent',
    'fallback',
  )).toBe('fallback');
  expect(regexGroups.text(
    regexGroups.match(unnamed),
    'absent',
    'fallback',
  )).toBe('fallback');
});
