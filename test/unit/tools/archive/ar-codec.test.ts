import { expect, it } from 'vitest';
import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import { HeaderParser as ArHeaderParser } from '@/tools/archive/ar/header-parser.js';
import { MemberDecoder as ArMemberDecoder } from '@/tools/archive/ar/member-decoder.js';
import { EIGHT } from '@/core/support/numbers/digits/eight.js';
import { FOUR } from '@/core/support/numbers/digits/four.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { ShortNameArHeaderFormatter } from '@/tools/archive/ar/short-name-ar-header-formatter.js';
import { SIX } from '@/core/support/numbers/digits/six.js';
import { SIXTEEN } from '@/core/support/numbers/values/sixteen.js';
import { SIXTY } from '@/core/support/numbers/values/sixty.js';
import { TEN } from '@/core/support/numbers/values/ten.js';
import { THREE } from '@/core/support/numbers/digits/three.js';
import { TWELVE } from '@/core/support/numbers/values/twelve.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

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
  padField(fields.mtime, TWELVE),
  padField(fields.uid, SIX),
  padField(fields.gid, SIX),
  padField(fields.mode, EIGHT),
  padField(fields.size, TEN),
  fields.end,
].join('');

const blankHeader = (overrides: Partial<HeaderFields> = {}): string => headerString({
  end: '`\n',
  gid: '',
  mode: '',
  mtime: '',
  name: 'a.txt/'.padEnd(SIXTEEN, ' '),
  size: String(THREE),
  uid: '',
  ...overrides,
}).slice(ZERO, SIXTY);

const member = (name: string): ArchiveMember => ({
  data: Buffer.alloc(ZERO),
  gid: ZERO,
  mode: OCTAL_644,
  mtime: ZERO,
  name,
  uid: ZERO,
});

const encoded = (name: string): Buffer => Buffer.from(formatter.format(member(name)), 'ascii');

const sized = (name: string, size: number): ArchiveMember => ({
  ...member(name),
  data: Buffer.alloc(size),
});

const DEFAULT_HEADER = {
  gid: ZERO,
  mode: OCTAL_644,
  mtime: ZERO,
  name: 'a.txt',
  size: THREE,
  uid: ZERO,
};
const EXPLICIT_OVERRIDES: Partial<HeaderFields> = {
  gid: '2',
  mode: '600',
  mtime: '10',
  size: '4',
  uid: '1',
};
const EXPLICIT_HEADER = {
  gid: TWO,
  mode: OCTAL_600,
  mtime: TEN,
  name: 'a.txt',
  size: FOUR,
  uid: ONE,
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
  expect(decoder.decode(payload)).toHaveLength(ONE);
  const truncated = Buffer.concat([
    MAGIC,
    Buffer.from(formatter.format(sized('trunc.txt', SIZE_SLICE + THREE)), 'ascii'),
    Buffer.from('ab', 'ascii'),
  ]);
  expect(() => decoder.decode(truncated)).toThrow('Truncated ar member');
});
