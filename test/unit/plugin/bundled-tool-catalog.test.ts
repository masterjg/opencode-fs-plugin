import { expect, it } from 'vitest';
import type { AnyTool } from '@/core/contracts/any-tool.js';
import { BundledToolCatalog } from '@/plugin/bundled-tool-catalog.js';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import type { Ro } from '@/core/support/readonly/ro.js';

it('exposes a copy of every bundled tool', (): void => {
  const catalog = new BundledToolCatalog();
  const tools = catalog.all();
  expect(tools.length).toBeGreaterThan(CollectionSizes.empty);
  expect(tools.some((tool: Ro<AnyTool>): boolean => tool.name === 'find')).toBe(true);
  expect(tools.some((tool: Ro<AnyTool>): boolean => tool.name === 'zip')).toBe(true);
  expect(catalog.all()).not.toBe(tools);
});
