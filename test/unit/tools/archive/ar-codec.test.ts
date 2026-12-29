import { expect, it } from 'vitest';
import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import { HeaderParser as ArHeaderParser } from '@/tools/archive/ar/header-parser.js';
import { MemberDecoder as ArMemberDecoder } from '@/tools/archive/ar/member-decoder.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import { ShortNameArHeaderFormatter } from '@/tools/archive/ar/short-name-ar-header-formatter.js';

const DEFAULT_FILE_MODE = 0o644;

const EXPLICIT_FILE_MODE = 0o600;

const ACTUAL_PAYLOAD_BYTES = 2;

const DECLARED_SIZE_EXCESS = 3;

const HEADER_LENGTH = 60;

const MTIME_FIELD_WIDTH = 12;

const UID_FIELD_WIDTH = 6;

const GID_FIELD_WIDTH = 6;

const MODE_FIELD_WIDTH = 8;

const SIZE_FIELD_WIDTH = 10;

const NAME_FIELD_WIDTH = 16;

const EMPTY_DATA_BYTES = 0;

const DEFAULT_GID = 0;

const DEFAULT_MTIME = 0;

const DEFAULT_UID = 0;

const DEFAULT_MEMBER_SIZE = 3;

const EXPLICIT_GID = 2;

const EXPLICIT_MTIME = 10;

const EXPLICIT_UID = 1;

const EXPLICIT_MEMBER_SIZE = 4;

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
  padField(fields.mtime, MTIME_FIELD_WIDTH),
  padField(fields.uid, UID_FIELD_WIDTH),
  padField(fields.gid, GID_FIELD_WIDTH),
  padField(fields.mode, MODE_FIELD_WIDTH),
  padField(fields.size, SIZE_FIELD_WIDTH),
  fields.end,
].join('');

const blankHeader = (overrides: Partial<HeaderFields> = {}): string => headerString({
  end: '`\n',
  gid: '',
  mode: '',
  mtime: '',
  name: 'a.txt/'.padEnd(NAME_FIELD_WIDTH, ' '),
  size: String(DEFAULT_MEMBER_SIZE),
  uid: '',
  ...overrides,
}).slice(SequenceIndexes.first, HEADER_LENGTH);

const member = (name: string): ArchiveMember => ({
  data: Buffer.alloc(EMPTY_DATA_BYTES),
  gid: DEFAULT_GID,
  mode: DEFAULT_FILE_MODE,
  mtime: DEFAULT_MTIME,
  name,
  uid: DEFAULT_UID,
});

const encoded = (name: string): Buffer => Buffer.from(formatter.format(member(name)), 'ascii');

const sized = (name: string, size: number): ArchiveMember => ({
  ...member(name),
  data: Buffer.alloc(size),
});

const DEFAULT_HEADER = {
  gid: DEFAULT_GID,
  mode: DEFAULT_FILE_MODE,
  mtime: DEFAULT_MTIME,
  name: 'a.txt',
  size: DEFAULT_MEMBER_SIZE,
  uid: DEFAULT_UID,
};

const EXPLICIT_OVERRIDES: Partial<HeaderFields> = {
  gid: '2',
  mode: '600',
  mtime: '10',
  size: '4',
  uid: '1',
};

const EXPLICIT_HEADER = {
  gid: EXPLICIT_GID,
  mode: EXPLICIT_FILE_MODE,
  mtime: EXPLICIT_MTIME,
  name: 'a.txt',
  size: EXPLICIT_MEMBER_SIZE,
  uid: EXPLICIT_UID,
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
  expect(decoder.decode(payload)).toHaveLength(CollectionSizes.single);
  const truncated = Buffer.concat([
    MAGIC,
    Buffer.from(
      formatter.format(sized('trunc.txt', ACTUAL_PAYLOAD_BYTES + DECLARED_SIZE_EXCESS)),
      'ascii',
    ),
    Buffer.from('ab', 'ascii'),
  ]);
  expect(() => decoder.decode(truncated)).toThrow('Truncated ar member');
});
