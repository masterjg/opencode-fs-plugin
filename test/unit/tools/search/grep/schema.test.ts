import { expect, it } from 'vitest';
import { Schema as GrepSchema } from '@/tools/search/grep/schema.js';

it('builds the grep input schema with required pattern', (): void => {
  const schema = new GrepSchema();
  expect(schema.build()).toBe(schema.schema);
  expect(schema.schema).toMatchObject({
    additionalProperties: false,
    required: ['pattern'],
    type: 'object',
  });
});
