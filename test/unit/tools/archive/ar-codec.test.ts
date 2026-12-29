import { expect, it } from 'vitest';
import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import { HeaderParser as ArHeaderParser } from '@/tools/archive/ar/header-parser.js';
import { MemberDecoder as ArMemberDecoder } from '@/tools/archive/ar/member-decoder.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { ShortNameArHeaderFormatter } from '@/tools/archive/ar/short-name-ar-header-formatter.js';
import { Values } from '@/core/support/numbers/values.js';

const OCTAL_600 = 0o600;
const OCTAL_644 = 0o644;
const SIZE_SLICE = 2;
const MAGIC = Buffer.from('!<arch>\n', 'ascii');
const formatter = new ShortNameArHeaderFormatter();

interface HeaderFields {
  readonly end: string;
  readonly gid: string;
  readonly mode: string;
  readonly mtime: string;
  readonly name: string;
  readonly size: string;
  readonly uid: string;
}

const padField = (text: string, width: number): string => text.padStart(width, ' ');

const headerString = (fields: HeaderFields): string => [
  fields.name,
  padField(fields.mtime, Values.twelve),
  padField(fields.uid, Digits.six),
  padField(fields.gid, Digits.six),
  padField(fields.mode, Digits.eight),
  padField(fields.size, Values.ten),
  fields.end,
].join('');

const blankHeader = (overrides: Partial<HeaderFields> = {}): string => headerString({
  end: '`\n',
  gid: '',
  mode: '',
  mtime: '',
  name: 'a.txt/'.padEnd(Values.sixteen, ' '),
  size: String(Digits.three),
  uid: '',
  ...overrides,
}).slice(Digits.zero, Values.sixty);

const member = (name: string): ArchiveMember => ({
  data: Buffer.alloc(Digits.zero),
  gid: Digits.zero,
  mode: OCTAL_644,
  mtime: Digits.zero,
  name,
  uid: Digits.zero,
});

const encoded = (name: string): Buffer => Buffer.from(formatter.format(member(name)), 'ascii');

const sized = (name: string, size: number): ArchiveMember => ({
  ...member(name),
  data: Buffer.alloc(size),
});

const DEFAULT_HEADER = {
  gid: Digits.zero,
  mode: OCTAL_644,
  mtime: Digits.zero,
  name: 'a.txt',
  size: Digits.three,
  uid: Digits.zero,
};
const EXPLICIT_OVERRIDES: Partial<HeaderFields> = {
  gid: '2',
  mode: '600',
  mtime: '10',
  size: '4',
  uid: '1',
};
const EXPLICIT_HEADER = {
  gid: Digits.two,
  mode: OCTAL_600,
  mtime: Values.ten,
  name: 'a.txt',
  size: Digits.four,
  uid: Digits.one,
};
const SKIPPED_MEMBERS = [
  '',
  '/',
  '/long',
];

it('parses ar headers and validates envelope fields', (): void => {
  const parser = new ArHeaderParser();
  expect(parser.parse(blankHeader())).toEqual(DEFAULT_HEADER);
  expect(parser.parse(blankHeader(EXPLICIT_OVERRIDES))).toEqual(EXPLICIT_HEADER);
  expect(() => parser.parse(blankHeader({ end: 'xx' }))).toThrow('Corrupt ar header');
  expect(() => parser.parse(blankHeader({ size: '' }))).toThrow('Invalid ar size field');
  expect(() => parser.parse(blankHeader({ mtime: 'xx' }))).toThrow('Invalid ar mtime field');
  expect(() => parser.parse(blankHeader({ mode: '9' }))).toThrow('Invalid ar mode field');
});

it('rejects non-ar archives and skips symbol-table names', (): void => {
  const decoder = new ArMemberDecoder();
  expect(() => decoder.decode(Buffer.from('not ar'))).toThrow('Not an ar archive');
  expect(decoder.decode(MAGIC)).toEqual([]);
  const skipped = Buffer.concat([MAGIC, ...SKIPPED_MEMBERS.map(encoded)]);
  expect(decoder.decode(skipped)).toEqual([]);
});

it('decodes ar members and rejects truncated payloads', (): void => {
  const decoder = new ArMemberDecoder();
  const payload = Buffer.concat([
    MAGIC,
    encoded('real.txt'),
    Buffer.from('x', 'ascii'),
  ]);
  expect(decoder.decode(payload)).toHaveLength(Digits.one);
  const truncated = Buffer.concat([
    MAGIC,
    Buffer.from(formatter.format(sized('trunc.txt', SIZE_SLICE + Digits.three)), 'ascii'),
    Buffer.from('ab', 'ascii'),
  ]);
  expect(() => decoder.decode(truncated)).toThrow('Truncated ar member');
});
