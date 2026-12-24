import { defineSuite } from './format-row-types.js';
import { namedKey115 } from '../named-keys.js';
import { PARSE_ROWS_A } from './env-file-parse-rows-a.js';
import { PARSE_ROWS_B } from './env-file-parse-rows-b.js';

defineSuite(namedKey115, [...PARSE_ROWS_A, ...PARSE_ROWS_B]);
