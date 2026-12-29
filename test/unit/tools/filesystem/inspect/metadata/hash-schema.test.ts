import { expect, it } from 'vitest';
import { Schema as HashSchema } from '@/tools/filesystem/inspect/hash/schema.js';
import { TypeBoxSchemaParser } from '@/core/schema/type-box-schema-parser.js';

it('validates optional hash input through the schema parser', (): void => {
  const schema = new HashSchema();

  const parser = new TypeBoxSchemaParser();
  expect(schema.build()).toBe(schema.schema);
  expect(parser.parse(
    schema.schema,
    {},
    'hash input',
  )).toEqual({});
  expect(() => parser.parse(
    schema.schema,
    { extra: true },
    'hash input',
  ))
    .toThrow('Invalid hash input');
});
