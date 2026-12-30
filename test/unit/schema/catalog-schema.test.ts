import { expect, it } from 'vitest';
import type { Document as CatalogDocument } from '@/core/schema/catalog/document.js';
import { Schema as CatalogSchema } from '@/core/schema/catalog/schema.js';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

const SCHEMA_MINIMUM = 0;

const SAMPLE_LITERAL_VALUE = 3;

const builder = new TypeBoxSchemaBuilder();

/**
 * Handles the spec operation.
 *
 * @param pipeable The pipeable input.
 * @param schema The schema input.
 * @returns The resulting value.
 */
const spec = (pipeable: string | boolean, schema: CatalogDocument['schema']): CatalogDocument => ({
  description: 'Demo tool.',
  mutates: false,
  name: 'demo',
  pipeable,
  schema,
});

const fullSchema: CatalogDocument['schema'] = {
  kind: 'Object',
  options: { additionalProperties: false },
  properties: {
    array: {
      items: { kind: 'String', options: { description: 'Item.' } },
      kind: 'Array',
      optional: true,
    },
    boolean: { kind: 'Boolean' },
    integer: { kind: 'Integer', options: { minimum: SCHEMA_MINIMUM } },
    literal: { constValue: SAMPLE_LITERAL_VALUE, kind: 'Literal' },
    record: {
      kind: 'Record',
      pattern: '^x$',
      value: { kind: 'Unknown' },
    },
    union: { anyOf: [{ constValue: 'a', kind: 'Literal' }], kind: 'Union' },
  },
};

it('builds all supported schema node kinds and exposes metadata', (): void => {
  const schema = new CatalogSchema(spec('filter', fullSchema), builder);
  expect(schema.description).toBe('Demo tool.');
  expect(schema.mutates).toBe(false);
  expect(schema.name).toBe('demo');
  expect(schema.pipeable).toBe('filter');
  expect(schema.build()).toBe(schema.schema);
  expect(schema.schema.type).toBe('object');
  expect(new CatalogSchema(spec('filter', { kind: 'Object' }), builder).schema.type).toBe('object');
  expect(new CatalogSchema(spec(false, { kind: 'String' }), builder).pipeable).toBe(false);
  expect(new CatalogSchema(spec('source', { kind: 'String' }), builder).pipeable).toBe('source');
  expect(new CatalogSchema(spec('sink', { kind: 'String' }), builder).pipeable).toBe('sink');
});

it('rejects malformed array, literal, record, union, and pipe modes', (): void => {
  /**
   * Handles the bad operation.
   *
   * @param node The node input.
   * @param pipeable The pipeable input.
   * @returns The resulting value.
   */
  const bad = (
    node: CatalogDocument['schema'],
    pipeable: string = 'filter',
  ): () => CatalogSchema => (): CatalogSchema => new CatalogSchema(
    spec(pipeable, node),
    builder,
  );
  expect(bad({ kind: 'Array' })).toThrow('Catalog array schema is missing items.');
  expect(bad({ kind: 'Literal' })).toThrow('Catalog literal schema is missing constValue.');
  expect(bad({ kind: 'Record', pattern: '^x$' })).toThrow(
    'Catalog record schema is missing pattern or value.',
  );
  expect(bad({ kind: 'Record', value: { kind: 'String' } })).toThrow(
    'Catalog record schema is missing pattern or value.',
  );
  expect(bad({ kind: 'Union' })).toThrow('Catalog union schema is missing branches.');
  expect(bad({ anyOf: [], kind: 'Union' })).toThrow('Catalog union schema is missing branches.');
  expect(bad({ kind: 'Nope' })).toThrow('Unknown catalog schema kind: Nope');
  expect(bad({ kind: 'String' }, 'bogus')).toThrow('Unknown tool pipe mode: bogus');
});
