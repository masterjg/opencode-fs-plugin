import { expect, it } from 'vitest';
import { DefinitionToolSpecBuilder } from '@/core/execution/definition-tool-spec-builder.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { schema } from '@support/schema/schema-fixtures.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { TSchema } from '@sinclair/typebox';
import { ZERO } from '@/core/support/numbers/zero.js';

it('builds immutable tool specs and copies schema parameters', (): void => {
  const builder = new DefinitionToolSpecBuilder();
  const params = [ONE];
  const tool = builder.build<{ readonly name: string }>({
    description: 'Demo.',
    handler: {
      execute: async (): Promise<ToolResult> => await Promise.resolve({
        metadata: { ok: true },
        stdout: Buffer.from('x'),
      }),
    },
    mutates: false,
    name: 'demo',
    pipeable: false,
    schema: { ...schema, params },
  });
  expect(tool.name).toBe('demo');
  expect(tool.description).toBe('Demo.');
  expect(tool.schema.params).toEqual(params);
  expect(tool.schema.params).not.toBe(params);
});

it('builds tool specs when schema parameters are absent', (): void => {
  const builder = new DefinitionToolSpecBuilder();
  const bare: TSchema = { ...schema };
  Reflect.deleteProperty(bare, 'params');
  const second = builder.build<Ro<never>>({
    description: 'Bare.',
    handler: {
      execute: async (): Promise<ToolResult> => await Promise.resolve({
        metadata: {},
        stdout: Buffer.alloc(ZERO),
      }),
    },
    mutates: true,
    name: 'bare',
    pipeable: 'filter',
    schema: bare,
  });
  expect(second.schema.params).toEqual([]);
});
