import {
  type EIGHT,
  FOUR,
  type SIXTEEN,
  ZERO,
} from '../core/numbers.js';
import type { ArchiveMember } from '../core/archive-util.js';

export type Entry = ArchiveMember;
export interface DecodedMember {
  readonly entry: Entry | undefined;
  readonly next: number;
  readonly radix: typeof EIGHT | typeof SIXTEEN;
}
export interface MemberSpan {
  readonly dataPadding: number;
  readonly dataStart: number;
}
export type CpioFields = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

/**
 * Appends the newc fields that follow the file size.
 *
 * @param head - Inode through file size, in newc order.
 * @param nameSize - Encoded member name length, including the NUL byte.
 * @returns All thirteen newc header fields.
 */
export const newcFields = (head: readonly number[], nameSize: number): number[] => [
  ...head,
  ZERO,
  ZERO,
  ZERO,
  ZERO,
  nameSize,
  ZERO,
];

/**
 * Computes the padding needed to reach the next four-byte boundary.
 *
 * @param value - Byte length to align.
 * @returns Padding length in bytes.
 */
export const align4 = (value: number): number => {
  const remainder: number = value % FOUR;
  return (FOUR - remainder) % FOUR;
};
