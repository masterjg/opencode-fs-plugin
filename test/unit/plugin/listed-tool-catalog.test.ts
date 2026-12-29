import { expect, it } from 'vitest';
import type { AnyTool } from '@/core/contracts/any-tool.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { ListedToolCatalog } from '@support/plugin/listed-tool-catalog.js';
import { pluginSupport } from '@support/plugin/plugin-support.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { schema } from '@support/schema.js';
import type { TSchema } from '@sinclair/typebox';

const bareSchema = (): TSchema => {
  const bare: TSchema = { ...schema };
  Reflect.deleteProperty(bare, 'params');
  return bare;
};

const bareTool = (): AnyTool => ({
  ...pluginSupport.demoTool('without-params', schema),
  schema: bareSchema(),
});

const onlyEntry = (listed: readonly Ro<AnyTool>[]): Ro<AnyTool> => {
  expect(listed).toHaveLength(Digits.one);
  const first = listed[Digits.zero];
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
    params: [Digits.one],
  });
  const catalog = new ListedToolCatalog([withParams]);
  const listed = catalog.all();
  const first = onlyEntry(listed);
  expect(first).not.toBe(withParams);
  expect(first.name).toBe('with-params');
  expect(first.description).toBe('with-params tool.');
  expect(first.schema.params).toEqual([Digits.one]);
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
  expect(listed).toHaveLength(Digits.two);
  expect(listed[Digits.zero]?.name).toBe('first');
  expect(listed[Digits.one]?.name).toBe('without-params');
});
