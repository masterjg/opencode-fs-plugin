import type { AnyTool } from '@/core/contracts/any-tool.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { ExitCodes } from '@/core/exit-codes.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

const emptySchema = new TypeBoxSchemaBuilder().object({}, { additionalProperties: false });

const results: BufferResultFactory = new BufferResultFactory();

const IO_ARGUMENT_INDEX = 2;

/**
 * Creates the tool.
 *
 * @param name The name input.
 * @param run The run input.
 * @param pipeable The pipeable input.
 * @returns The resulting value.
 */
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

    /**
     * Runs the configured value.
     *
     * @param args The args input.
     * @returns The resulting value.
     */
    run: async (...args: Ro<Parameters<AnyTool['run']>>): Promise<ToolResult> => await run(args[IO_ARGUMENT_INDEX]),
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
    ExitCodes.failure,
  ),
));

/**
 * Shared fake pipe stage tools and result factories for pipe tests.
 */
export const pipeFixtureSupport = {
  makeTool,
  numberedTool,
  plainTool,
};
