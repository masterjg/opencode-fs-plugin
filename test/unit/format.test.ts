import { defineSuite } from './format-row-types.js';
import { ERROR_ROWS } from './format-error-rows.js';
import { FORMAT_ROWS } from './format-format-rows.js';
import { SCHEMA_ROWS } from './format-schema-rows.js';

defineSuite('format helpers', FORMAT_ROWS);
defineSuite('error helpers', ERROR_ROWS);
defineSuite('schema parsing', SCHEMA_ROWS);
