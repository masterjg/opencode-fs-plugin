import { mutableSchema, parseSchema } from '../../src/core/schema.js';
import { ONE, TWO } from '../../src/core/numbers.js';
import { expect } from 'vitest';
import { FsError } from '../../src/core/errors.js';
import type { Row } from './format-row-types.js';
import { typebox } from '../../src/core/typebox.js';

const schema = typebox.object({ name: typebox.string() }, { additionalProperties: false });

export const SCHEMA_ROWS: readonly Row[] = [
  ['accepts valid input', (): void => {
    expect(parseSchema(schema, { name: 'x' })).toEqual({ name: 'x' });
  }],
  ['copies present and missing schema parameter lists', (): void => {
    const present = { ...typebox.string(), params: [ONE, TWO] };
    expect(mutableSchema(typebox.string()).params).toEqual([]);
    expect(mutableSchema(present).params).toEqual([ONE, TWO]);
  }],
  ['rejects invalid input with a useful label', (): void => {
    expect((): unknown => parseSchema(
      schema,
      { name: ONE },
      'tool input',
    )).toThrow(/Invalid tool input/u);
    expect((): unknown => parseSchema(
      schema,
      {},
      'tool input',
    )).toThrow(FsError);
    expect((): unknown => parseSchema(
      schema,
      { extra: true, name: 'x' },
      'tool input',
    )).toThrow(/Unexpected property/u);
  }],
];
