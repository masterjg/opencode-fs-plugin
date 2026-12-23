import {
  describe,
  it,
} from 'vitest';
import { ERROR_ROWS } from './format-error-rows.js';
import { FORMAT_ROWS } from './format-format-rows.js';
import type { Row } from './format-row-types.js';
import { SCHEMA_ROWS } from './format-schema-rows.js';

const SUITES: readonly (readonly [string, readonly Row[]])[] = [
  ['format helpers', FORMAT_ROWS],
  ['error helpers', ERROR_ROWS],
  ['schema parsing', SCHEMA_ROWS],
];

for (const [title, rows] of SUITES) {
  describe(title, (): void => {
    for (const [name, body] of rows) {
      it(name, body);
    }
  });
}
