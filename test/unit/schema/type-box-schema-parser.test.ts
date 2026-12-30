import { expect, it } from 'vitest';
import { FsError } from '@/core/errors/fs-error.js';
import { schema } from '@support/schema.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaParser } from '@/core/schema/type-box-schema-parser.js';

const SAMPLE_PARAM = 1;

const INVALID_NAME_VALUE = 1;

it('accepts valid input and copies present parameter lists', (): void => {
  const parser = new TypeBoxSchemaParser();
  const value: unknown = parser.parse(
    schema,
    { name: 'x' },
    'tool input',
  );
  expect(value).toEqual({ name: 'x' });
  const withParams: TSchema = { ...schema, params: [SAMPLE_PARAM] };
  expect(parser.parse(
    withParams,
    { name: 'y' },
    'tool input',
  )).toEqual({ name: 'y' });
});

it('rejects invalid input with labelled error details', (): void => {
  const parser = new TypeBoxSchemaParser();

  /**
   * Parses the invalid.
   *
   * @returns The resulting value.
   */
  const parseInvalid = (): unknown => parser.parse(
    schema,
    { name: INVALID_NAME_VALUE },
    'tool input',
  );
  expect(parseInvalid).toThrow(FsError);
  expect(parseInvalid).toThrow(/Invalid tool input/u);
  expect((): unknown => parser.parse(
    schema,
    {},
    'tool input',
  )).toThrow(/Invalid tool input/u);

  /**
   * Handles the extra operation.
   *
   * @returns The resulting value.
   */
  const extra: () => unknown = (): unknown => parser.parse(
    schema,
    { extra: true, name: 'x' },
    'tool input',
  );
  expect(extra).toThrow(/Unexpected property/u);
});
