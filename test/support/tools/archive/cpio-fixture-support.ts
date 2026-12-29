import { EIGHT } from '@/core/support/numbers/digits/eight.js';
import { SIXTEEN } from '@/core/support/numbers/values/sixteen.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const ALIGNMENT = 4;
const CPIO_FIELDS = 13;
const PAD = '0';

const field = (value: number): string => value.toString(SIXTEEN).padStart(EIGHT, PAD);

const align4 = (value: number): number => {
  const remainder: number = value % ALIGNMENT;
  return (ALIGNMENT - remainder) % ALIGNMENT;
};

const rawHeader = (fields: readonly string[]): Buffer => Buffer.from(
  `070701${fields.join('')}`,
  'ascii',
);

const headerFields = (values: readonly number[]): Buffer => rawHeader(
  values.map((value: number): string => field(value)),
);

const blankFields = (): string[] => Array.from(
  { length: CPIO_FIELDS },
  (): string => field(ZERO),
);

/** Shared cpio header fixtures for codec and tool tests. */
export const cpioFixtureSupport = {
  align4,
  blankFields,
  headerFields,
  rawHeader,
};
