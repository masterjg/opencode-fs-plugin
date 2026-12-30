import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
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

/**
 * Handles the pad field operation.
 *
 * @param text The text input.
 * @param width The width input.
 * @returns The resulting value.
 */
const padField = (text: string, width: number): string => text.padStart(width, ' ');

/**
 * Handles the header string operation.
 *
 * @param fields The fields input.
 * @returns The resulting value.
 */
const headerString = (fields: HeaderFields): string => [
  fields.name,
  padField(fields.mtime, MTIME_FIELD_WIDTH),
  padField(fields.uid, UID_FIELD_WIDTH),
  padField(fields.gid, GID_FIELD_WIDTH),
  padField(fields.mode, MODE_FIELD_WIDTH),
  padField(fields.size, SIZE_FIELD_WIDTH),
  fields.end,
].join('');

/**
 * Handles the blank header operation.
 *
 * @param overrides The overrides input.
 * @returns The resulting value.
 */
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

/**
 * Handles the member operation.
 *
 * @param name The name input.
 * @returns The resulting value.
 */
const member = (name: string): ArchiveMember => ({
  data: Buffer.alloc(EMPTY_DATA_BYTES),
  gid: DEFAULT_GID,
  mode: DEFAULT_FILE_MODE,
  mtime: DEFAULT_MTIME,
  name,
  uid: DEFAULT_UID,
});

/**
 * Handles the encoded operation.
 *
 * @param name The name input.
 * @returns The resulting value.
 */
const encoded = (name: string): Buffer => Buffer.from(formatter.format(member(name)), 'ascii');

/**
 * Handles the sized operation.
 *
 * @param name The name input.
 * @param size The size input.
 * @returns The resulting value.
 */
const sized = (name: string, size: number): ArchiveMember => ({
  ...member(name),
  data: Buffer.alloc(size),
});

/**
 * Handles the encoded size operation.
 *
 * @param name The name input.
 * @param size The size input.
 * @returns The resulting value.
 */
const encodedSize = (name: string, size: number): Buffer => Buffer.from(
  formatter.format(sized(name, size)),
  'ascii',
);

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

/**
 * Shared ar archive codec fixtures and helpers.
 */
export const arFixtureSupport = {
  actualPayloadBytes: ACTUAL_PAYLOAD_BYTES,
  blankHeader,
  declaredSizeExcess: DECLARED_SIZE_EXCESS,
  defaultHeader: DEFAULT_HEADER,
  encoded,
  encodedSize,
  explicitHeader: EXPLICIT_HEADER,
  explicitOverrides: EXPLICIT_OVERRIDES,
  magic: MAGIC,
  skippedMembers: SKIPPED_MEMBERS,
};
