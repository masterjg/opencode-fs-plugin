import { NumberRadices } from '@/core/number-radices.js';

const ALIGNMENT = 4;

const BLANK_FIELD_VALUE = 0;

const CPIO_FIELD_DIGITS = 8;

const CPIO_FIELDS = 13;

const PAD = '0';

/**
 * Handles the field operation.
 *
 * @param value The value input.
 * @returns The resulting value.
 */
const field = (value: number): string => value.toString(NumberRadices.hexadecimal)
  .padStart(CPIO_FIELD_DIGITS, PAD);

/**
 * Handles the align4 operation.
 *
 * @param value The value input.
 * @returns The resulting value.
 */
const align4 = (value: number): number => {
  const remainder: number = value % ALIGNMENT;
  return (ALIGNMENT - remainder) % ALIGNMENT;
};

/**
 * Handles the raw header operation.
 *
 * @param fields The fields input.
 * @returns The resulting value.
 */
const rawHeader = (fields: readonly string[]): Buffer => Buffer.from(
  `070701${fields.join('')}`,
  'ascii',
);

/**
 * Handles the header fields operation.
 *
 * @param values The values input.
 * @returns The resulting value.
 */
const headerFields = (values: readonly number[]): Buffer => rawHeader(
  values.map((value: number): string => field(value)),
);

/**
 * Handles the blank fields operation.
 *
 * @returns The resulting value.
 */
const blankFields = (): string[] => Array.from(
  { length: CPIO_FIELDS },
  (): string => field(BLANK_FIELD_VALUE),
);

/**
 * Shared cpio header fixtures for codec and tool tests.
 */
export const cpioFixtureSupport = {
  align4,
  blankFields,
  headerFields,
  rawHeader,
};
