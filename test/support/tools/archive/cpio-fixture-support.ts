import { Digits } from '@/core/support/numbers/digits.js';
import { Values } from '@/core/support/numbers/values.js';

const ALIGNMENT = 4;
const CPIO_FIELDS = 13;
const PAD = '0';

const field = (value: number): string => value.toString(Values.sixteen).padStart(Digits.eight, PAD);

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
  (): string => field(Digits.zero),
);

/** Shared cpio header fixtures for codec and tool tests. */
export const cpioFixtureSupport = {
  align4,
  blankFields,
  headerFields,
  rawHeader,
};
