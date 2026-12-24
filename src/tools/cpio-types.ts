import {
  type EIGHT,
  FOUR,
  type SIXTEEN,
  ZERO,
} from '../core/numbers.js';
import type { ArchiveMember } from '../core/archive-util.js';
export type Entry = ArchiveMember;
export type DecodedMember = { readonly entry: Entry | undefined; readonly next: number }
  & { readonly radix: typeof EIGHT | typeof SIXTEEN };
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
  Exclude<Extract<Exclude<Extract<number, unknown>, never>, unknown>, never>,
  number,
  number,
  number,
  number,
  number,
  number,
];
export const newcFields = (head: readonly number[], nameSize: number): number[] => [
  ...head,
  ZERO,
  ZERO,
  ZERO,
  ZERO,
  nameSize,
  ZERO,
];
export const align4 = (value: number): number => {
  const remainder: number = value % FOUR;
  return (FOUR - remainder) % FOUR;
};
