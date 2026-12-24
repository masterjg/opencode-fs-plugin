import {
  ONE,
  THREE,
  TWO,
} from '../../src/core/numbers.js';
import { withProperty } from '../values.js';

const BLANK_LINES = { entries: withProperty('a', 'one\n\nthree\n') };
const FIVE_LINES = { entries: withProperty('a', '1\n2\n3\n4\n5\n') };
const WORDS = { entries: withProperty('a', 'one two\nthree\n') };

/** Shared hook fixtures for text option cases. */
export const HOOKS: unknown = {
  before: [
    BLANK_LINES,
    BLANK_LINES,
    FIVE_LINES,
    FIVE_LINES,
    FIVE_LINES,
    FIVE_LINES,
    FIVE_LINES,
    FIVE_LINES,
    WORDS,
    WORDS,
    WORDS,
    { entries: withProperty('a', 'hello') },
  ],
  check: [
    { noBlankLine: true },
    {
      wcColumns: [
        '0',
        '0',
        '0',
      ],
    },
    {
      wcColumns: [
        '1',
        '0',
        '3',
      ],
    },
  ],
  values: [
    TWO,
    THREE,
    ONE,
  ],
};
