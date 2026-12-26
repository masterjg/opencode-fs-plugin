import { expect, it } from 'vitest';
import { FsError } from '@/core/support/errors/fs-error.js';
import { ONE } from '@/core/support/numbers/one.js';
import { schema } from '../../support/schema/schema-fixtures.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaParser } from '@/core/schema/type-box-schema-parser.js';

it('accepts valid input and copies present parameter lists', (): void => {
  const parser = new TypeBoxSchemaParser();
  const value: unknown = parser.parse(
    schema,
    { name: 'x' },
    'tool input',
  );
  expect(value).toEqual({ name: 'x' });
  const withParams: TSchema = { ...schema, params: [ONE] };
  expect(parser.parse(
    withParams,
    { name: 'y' },
    'tool input',
  )).toEqual({ name: 'y' });
});

it('rejects invalid input with labelled error details', (): void => {
  const parser = new TypeBoxSchemaParser();
  expect((): unknown => parser.parse(
    schema,
    { name: ONE },
    'tool input',
  )).toThrow(FsError);
  expect((): unknown => parser.parse(
    schema,
    { name: ONE },
    'tool input',
  ))
    .toThrow(/Invalid tool input/u);
  expect((): unknown => parser.parse(
    schema,
    {},
    'tool input',
  )).toThrow(/Invalid tool input/u);
  const extra: () => unknown = (): unknown => parser.parse(
    schema,
    { extra: true, name: 'x' },
    'tool input',
  );
  expect(extra).toThrow(/Unexpected property/u);
});
