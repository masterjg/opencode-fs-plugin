import { expect, it } from 'vitest';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

const MIN_STRING_LENGTH = 1;

const INTEGER_MINIMUM = 0;

it('builds primitive and literal schema nodes with options', (): void => {
  const builder = new TypeBoxSchemaBuilder();
  expect(builder.string({ minLength: MIN_STRING_LENGTH })).toMatchObject({
    minLength: MIN_STRING_LENGTH,
    type: 'string',
  });
  expect(builder.boolean()).toMatchObject({ type: 'boolean' });
  expect(builder.integer({ minimum: INTEGER_MINIMUM })).toMatchObject({
    minimum: INTEGER_MINIMUM,
    type: 'integer',
  });
  expect(builder.unknown({ description: 'any' })).toMatchObject({ description: 'any' });
  expect(builder.literal('mode', { description: 'kind' })).toMatchObject({
    const: 'mode',
    description: 'kind',
  });
});

it('builds collection schema nodes with options', (): void => {
  const builder = new TypeBoxSchemaBuilder();
  expect(builder.array(builder.string(), { description: 'items' })).toMatchObject({
    description: 'items',
    items: { type: 'string' },
    type: 'array',
  });
  expect(builder.object({
    name: builder.optional(builder.string()),
  }, { additionalProperties: false })).toMatchObject({
    additionalProperties: false,
    properties: { name: { type: 'string' } },
    type: 'object',
  });
  const record = builder.record(
    '^item-',
    builder.integer(),
    { description: 'lookup' },
  );
  expect(record).toMatchObject({ description: 'lookup', type: 'object' });
  expect(Object.keys(record.patternProperties)).toEqual(['^item-']);
  expect(Object.values(record.patternProperties)).toMatchObject([{ type: 'integer' }]);
  expect(builder.union([
    builder.literal('a'),
    builder.literal('b'),
  ], { description: 'choice' })).toMatchObject({
    anyOf: [{ const: 'a' }, { const: 'b' }],
    description: 'choice',
  });
});
