import { describe } from 'vitest';
import { namedKey115 } from '../named-keys.js';
import { PARSE_ROWS_A } from './env-file-parse-rows-a.js';
import { PARSE_ROWS_B } from './env-file-parse-rows-b.js';
import { register } from './env-file-support.js';

describe(namedKey115, (): void => {
  register(PARSE_ROWS_A);
  register(PARSE_ROWS_B);
});
