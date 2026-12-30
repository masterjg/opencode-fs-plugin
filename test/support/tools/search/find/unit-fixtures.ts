const TMPFS_MAGIC = 0x01021994;

const UNKNOWN_MAGIC = 0x1234;

const FRACTIONAL_SIZE_QUANTITY = 2.5;

const FAKE_AVAILABLE_BLOCKS = 0;

const FAKE_FREE_BLOCKS = 0;

const FAKE_TOTAL_BLOCKS = 0;

const FAKE_BLOCK_SIZE = 0;

const FAKE_FREE_INODES = 0;

const FAKE_TOTAL_INODES = 0;

const FAKE_FRAGMENT_SIZE = 0;

const POSITIVE_SIGN = 1;

const NEGATIVE_SIGN = -1;

const EXACT_SIGN = 0;

const LOWER_ACTUAL_VALUE = 0;

const MATCHING_ACTUAL_VALUE = 1;

const HIGHER_ACTUAL_VALUE = 2;

const EXPECTED_COMPARISON_VALUE = 1;

const INODE_OFFSET = 1;

const FAKE_STATS_FS = {
  bavail: FAKE_AVAILABLE_BLOCKS,
  bfree: FAKE_FREE_BLOCKS,
  blocks: FAKE_TOTAL_BLOCKS,
  bsize: FAKE_BLOCK_SIZE,
  ffree: FAKE_FREE_INODES,
  files: FAKE_TOTAL_INODES,
  frsize: FAKE_FRAGMENT_SIZE,
  type: TMPFS_MAGIC,
};

/**
 * Shared find-expression unit test fixtures and numeric constants.
 */
export const unitFixtures = {
  exactSign: EXACT_SIGN,
  expectedComparisonValue: EXPECTED_COMPARISON_VALUE,
  fakeStatsFs: FAKE_STATS_FS,
  fractionalSizeQuantity: FRACTIONAL_SIZE_QUANTITY,
  higherActualValue: HIGHER_ACTUAL_VALUE,
  inodeOffset: INODE_OFFSET,
  lowerActualValue: LOWER_ACTUAL_VALUE,
  matchingActualValue: MATCHING_ACTUAL_VALUE,
  negativeSign: NEGATIVE_SIGN,
  positiveSign: POSITIVE_SIGN,
  tmpfsMagic: TMPFS_MAGIC,
  unknownMagic: UNKNOWN_MAGIC,
};
