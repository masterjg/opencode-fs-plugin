import { expect, it } from 'vitest';
import type { AnyTool } from '@/core/contracts/any-tool.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ListedToolCatalog } from '@support/plugin/listed-tool-catalog.js';
import { pluginSupport } from '@support/plugin/plugin-support.js';
import type { Ro } from '@/core/readonly/ro.js';
import { schema } from '@support/schema.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { TSchema } from '@sinclair/typebox';

const SAMPLE_PARAM = 1;

const MULTI_TOOL_COUNT = 2;

/**
 * Handles the bare schema operation.
 *
 * @returns The resulting value.
 */
const bareSchema = (): TSchema => {
  const bare: TSchema = { ...schema };
  Reflect.deleteProperty(bare, 'params');
  return bare;
};

/**
 * Handles the bare tool operation.
 *
 * @returns The resulting value.
 */
const bareTool = (): AnyTool => ({
  ...pluginSupport.demoTool('without-params', schema),
  schema: bareSchema(),
});

/**
 * Handles the only entry operation.
 *
 * @param listed The listed input.
 * @returns The resulting value.
 */
const onlyEntry = (listed: readonly Ro<AnyTool>[]): Ro<AnyTool> => {
  expect(listed).toHaveLength(CollectionSizes.single);
  const first = listed[SequenceIndexes.first];
  if (typeof first === 'undefined') {
    throw new Error('missing catalog entry');
  }
  return first;
};

it('starts with an empty tool catalog by default', (): void => {
  const catalog = new ListedToolCatalog();
  expect(catalog.all()).toEqual([]);
});

it('copies catalog tools and parameter arrays', (): void => {
  const withParams: AnyTool = pluginSupport.demoTool('with-params', {
    ...schema,
    params: [SAMPLE_PARAM],
  });
  const catalog = new ListedToolCatalog([withParams]);
  const listed = catalog.all();
  const first = onlyEntry(listed);
  expect(first).not.toBe(withParams);
  expect(first.name).toBe('with-params');
  expect(first.description).toBe('with-params tool.');
  expect(first.schema.params).toEqual([SAMPLE_PARAM]);
  expect(first.schema.params).not.toBe(withParams.schema.params);
  expect(catalog.all()).not.toBe(listed);
});

it('provides an empty parameter list for tools without parameters', (): void => {
  const catalog = new ListedToolCatalog([bareTool()]);
  const first = onlyEntry(catalog.all());
  expect(first.name).toBe('without-params');
  expect(first.schema.params).toEqual([]);
});

it('returns every tool in order from a multi-tool catalog', (): void => {
  const catalog = new ListedToolCatalog([
    pluginSupport.demoTool('first', schema),
    bareTool(),
  ]);
  const listed = catalog.all();
  expect(listed).toHaveLength(MULTI_TOOL_COUNT);
  expect(listed[SequenceIndexes.first]?.name).toBe('first');
  expect(listed[SequenceIndexes.next]?.name).toBe('without-params');
});
