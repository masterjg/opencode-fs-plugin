import type { AnyTool } from '@/core/contracts/any-tool.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { IO } from '@/core/contracts/io.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

const emptySchema = new TypeBoxSchemaBuilder().object({}, { additionalProperties: false });
const results: BufferResultFactory = new BufferResultFactory();

const makeTool = function makeTool(
  name: string,
  run: (io: Ro<IO>) => Promise<ToolResult>,
  pipeable: AnyTool['pipeable'] = 'filter',
): AnyTool {
  return {
    description: name,
    mutates: false,
    name,
    pipeable,
    run: async (...args: Ro<Parameters<AnyTool['run']>>): Promise<ToolResult> => await run(args[TWO]),
    schema: emptySchema,
  };
};

const plainTool = makeTool('plain', async (): Promise<ToolResult> => await Promise.resolve(
  results.text('last'),
));

const numberedTool = makeTool('numbered', async (): Promise<ToolResult> => await Promise.resolve(
  results.text(
    'out',
    {},
    ONE,
  ),
));

/** Shared fake pipe stage tools and result factories for pipe tests. */
export const pipeFixtureSupport = {
  makeTool,
  numberedTool,
  plainTool,
};
