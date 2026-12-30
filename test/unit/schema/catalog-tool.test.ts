import { expect, it } from 'vitest';
import { Schema as CatalogSchema } from '@/core/schema/catalog/schema.js';
import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/**
 * Creates the tool.
 *
 * @returns The resulting value.
 */
const makeTool = (): CatalogTool<Record<string, never>> => {
  const schema = new CatalogSchema({
    description: 'Demo tool.',
    mutates: true,
    name: 'demo',
    pipeable: false,
    schema: {
      kind: 'Object',
      options: { additionalProperties: false },
      properties: {},
    },
  }, new TypeBoxSchemaBuilder());
  const handler: ToolHandler<Record<string, never>> = {
    /**
     * Executes the configured value.
     *
     * @param context The context input.
     * @param input The input argument.
     * @param io The io input.
     * @returns The resulting value.
     */
    execute: async (context: Ro<RunContext>, input: Ro<Record<string, never>>, io: Ro<IO>) => {
      await Promise.resolve();
      return {
        metadata: { keys: Object.keys(input).length, piped: io.piped ?? false },
        stdout: Buffer.from(context.tmpdir),
      };
    },
  };
  return new CatalogTool<Record<string, never>>(schema, handler);
};

it('exposes schema metadata and delegates tool execution', async (): Promise<void> => {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    const tool = makeTool();
    expect(tool.description).toBe('Demo tool.');
    expect(tool.mutates).toBe(true);
    expect(tool.name).toBe('demo');
    expect(tool.pipeable).toBe(false);
    expect(tool.schema.type).toBe('object');
    const context = runContextSupport.create({
      runtime: fixture.runtime,
      sandbox: fixture.sandbox,
    });
    const result = await tool.run(
      context,
      {},
      { piped: false },
    );
    expect(result.stdout.toString('utf8')).toBe(fixture.runtime.tmpdir());
    expect(result.metadata).toEqual({ keys: CollectionSizes.empty, piped: false });
  });
});
